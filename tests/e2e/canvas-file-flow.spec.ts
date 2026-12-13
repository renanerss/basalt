import { expect, test } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createEmptyCanvas, encodeCanvas } from '../../src/domain/canvas'
import { canvasPoint, temporaryCanvas } from './helpers'

test('protects unconfirmed and already-open destinations', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  const typed = join(fixture.dir, 'Já existe.txt')
  const original = 'existing bytes'
  try {
    await writeFile(typed + '.cnv', original)
    const page = await app.firstWindow()
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
    }, typed)
    await page.getByRole('button', { name: 'Salvar como…' }).click()
    await expect(page.getByRole('alert')).toHaveText(/Já existe um arquivo .cnv/)
    expect(await readFile(typed + '.cnv', 'utf8')).toBe(original)
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
    }, fixture.path)
    const waiting = app.waitForEvent('window')
    await page.getByRole('button', { name: 'Novo canvas' }).click()
    const newPage = await waiting
    await newPage.getByRole('button', { name: 'Salvar como…' }).click()
    await expect(newPage.getByRole('alert')).toHaveText(/aberto em outra janela/)
    expect(await readFile(fixture.path, 'utf8')).toBe(encodeCanvas(createEmptyCanvas()))
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('saves a new blank canvas with the renderer offline', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch(null)
  try {
    const page = await app.firstWindow()
    const destination = join(fixture.dir, 'Meu primeiro canvas.cnv')
    await page.context().setOffline(true)
    expect(await page.evaluate(() => navigator.onLine)).toBe(false)
    await app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
    }, destination)
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-renderer', 'webgl')
    await page.keyboard.press('Control+s')
    await expect(page).toHaveTitle(/Meu primeiro canvas\.cnv/)
    expect(await readFile(destination, 'utf8')).toBe(encodeCanvas(createEmptyCanvas()))
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('handles close requested before the document renderer subscribes', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const first = await app.firstWindow()
    await expect(first.getByTestId('canvas-surface')).toHaveAttribute('data-renderer', 'webgl')
    await app.evaluate(({ ipcMain }, document) => {
      ipcMain.removeHandler('document:current')
      ipcMain.handle('document:current', () => new Promise((resolve) => {
        const state = globalThis as typeof globalThis & { releaseDocument?: () => void }
        state.releaseDocument = () => resolve({ ok: true, value: { document, fileName: null } })
      }))
    }, createEmptyCanvas())
    const waiting = app.waitForEvent('window')
    await first.getByRole('button', { name: 'Novo canvas' }).click()
    const page = await waiting
    await expect.poll(() => app.evaluate(() => 'releaseDocument' in globalThis)).toBe(true)
    const closed = page.waitForEvent('close')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().sort((a, b) => b.id - a.id)[0].close()
    })
    await app.evaluate(() => {
      (globalThis as typeof globalThis & { releaseDocument?: () => void }).releaseDocument?.()
    })
    await closed
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => undefined)
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})

test('keeps the canvas editable after a save conflict and preserves the edited copy', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  const external = encodeCanvas({ ...createEmptyCanvas(), order: ['fora'], entities: {
    fora: { id: 'fora', kind: 'note', text: 'Alteração externa', box: { x: 0, y: 0, width: 160, height: 120 } },
  } })
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await writeFile(fixture.path, external)
    await page.getByRole('button', { name: 'Nota', exact: true }).click()
    const { x, y } = await canvasPoint(page, { x: 0, y: 0 })
    await page.mouse.click(x, y)
    const note = page.getByRole('textbox', { name: 'Texto da nota' })
    await note.fill('Edição local')
    await note.press('Control+Enter')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await expect(page.getByRole('alert')).toHaveText(/alterado fora do aplicativo/)
    expect(page.isClosed()).toBe(false)
    expect(await readFile(fixture.path, 'utf8')).toBe(external)
    const copy = join(fixture.dir, 'Cópia da revisão.cnv')
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
    }, copy)
    await page.getByRole('button', { name: 'Salvar como…' }).click()
    await expect(page).toHaveTitle(/Cópia da revisão\.cnv/)
    expect(await readFile(copy, 'utf8')).toContain('Edição local')
    expect(await readFile(fixture.path, 'utf8')).toBe(external)
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => undefined)
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})

test('blocks new edits while closing during a pending Save As', async () => {
  const fixture = await temporaryCanvas({ ...createEmptyCanvas(), order: ['n'], entities: {
    n: { id: 'n', kind: 'note', text: 'Versão original', box: { x: 0, y: 0, width: 160, height: 120 } },
  } })
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const copy = join(fixture.dir, 'Cópia em andamento.cnv')
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
      const fs = process.getBuiltinModule('fs/promises')!
      const link = fs.link
      fs.link = async (source, target) => {
        await new Promise<void>((release) => Object.assign(globalThis, { releaseSave: release }))
        await link(source, target)
      }
    }, copy)
    await page.getByRole('button', { name: 'Salvar como…' }).click()
    await expect.poll(() => app.evaluate(() => 'releaseSave' in globalThis)).toBe(true)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    await expect(page.locator('main')).toHaveAttribute('inert', '')
    const pos = await canvasPoint(page, { x: 20, y: 20 })
    await page.mouse.dblclick(pos.x, pos.y)
    await expect(page.locator('textarea[aria-label="Texto da nota"]')).toHaveCount(0, { timeout: 1000 })
    await app.evaluate(() => {
      (globalThis as typeof globalThis & { releaseSave?: () => void }).releaseSave?.()
    })
    await expect.poll(() => page.isClosed()).toBe(true)
    expect(await readFile(copy, 'utf8')).toContain('Versão original')
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => undefined)
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})

test('closes a document window when loading its document fails', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const first = await app.firstWindow()
    await expect(first.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('document:current')
      ipcMain.handle('document:current', () => { throw new Error('Document load failed') })
    })
    const next = app.waitForEvent('window')
    await first.getByRole('button', { name: 'Novo canvas' }).click()
    const page = await next
    await expect(page.getByRole('alert')).toHaveText('Não foi possível abrir o canvas.')
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows().sort((a, b) => b.id - a.id)[0].close()
    })
    await expect.poll(() => page.isClosed(), { timeout: 1500 }).toBe(true)
    expect(first.isClosed()).toBe(false)
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => undefined)
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})

test('closes an unsaved new canvas when choosing Not to save and keeps it open on Cancel', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch(null)
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await page.getByRole('button', { name: 'Nota', exact: true }).click()
    const { x, y } = await canvasPoint(page, { x: 0, y: 0 })
    await page.mouse.click(x, y)
    await page.keyboard.press('Escape')

    await app.evaluate(({ dialog }) => {
      let calls = 0
      dialog.showMessageBox = async () => ({ response: calls++ === 0 ? 2 : 1, checkboxChecked: false })
    })
    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close() })
    await expect(page.locator('main')).not.toHaveAttribute('inert', '')
    expect(page.isClosed()).toBe(false)

    await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].close() })
    await expect.poll(() => page.isClosed(), { timeout: 2000 }).toBe(true)
  } finally {
    await app.evaluate(({ app }) => app.exit()).catch(() => undefined)
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})

test('renames the project inline before saving and renames the saved file on disk', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch(null)
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await page.getByRole('button', { name: 'Renomear projeto' }).click()
    const input = page.getByRole('textbox', { name: 'Nome do projeto' })
    await input.fill('Mapa inicial')
    await input.press('Enter')
    await expect(page).toHaveTitle(/Mapa inicial · Basalt/)

    await app.evaluate(({ dialog }, dir) => {
      (dialog as unknown as { showSaveDialog: (_win: unknown, options: { defaultPath?: string }) => Promise<{ canceled: boolean; filePath: string }> }).showSaveDialog = async (_win, options) => {
        (globalThis as typeof globalThis & { __suggested?: string }).__suggested = options.defaultPath
        return { canceled: false, filePath: dir + '\\Mapa inicial.cnv' }
      }
    }, fixture.dir)
    await page.keyboard.press('Control+s')
    await expect(page).toHaveTitle(/Mapa inicial\.cnv · Basalt/)
    const suggested = await app.evaluate(() => (globalThis as typeof globalThis & { __suggested?: string }).__suggested ?? '')
    expect(suggested).toBe('Mapa inicial.cnv')

    await page.getByRole('button', { name: 'Renomear projeto' }).click()
    await page.getByRole('textbox', { name: 'Nome do projeto' }).fill('Mapa renomeado')
    await page.getByRole('textbox', { name: 'Nome do projeto' }).press('Enter')
    await expect(page).toHaveTitle(/Mapa renomeado\.cnv · Basalt/)
    expect(await readFile(join(fixture.dir, 'Mapa renomeado.cnv'), 'utf8')).toBe(encodeCanvas(createEmptyCanvas()))
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
