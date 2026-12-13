import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { decodeCanvas } from '../../src/domain/canvas'
import { temporaryCanvas } from './helpers'

test('creates Excalidraw-style text, styles it in inspector, connects arrows, and persists in .cnv', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await canvas.boundingBox())!
    const x1 = bounds.x + bounds.width / 2 - 120
    const y1 = bounds.y + bounds.height / 2 - 40
    const x2 = x1 + 320

    await page.getByTestId('theme-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    await page.getByRole('button', { name: 'Texto' }).click()
    await expect(page.getByRole('region', { name: 'Propriedades de texto' })).toBeVisible()

    await page.mouse.click(x1, y1)
    const editor = page.getByLabel('Texto no canvas')
    await expect(editor).toBeVisible()
    await editor.fill('Combate')
    await editor.press('Control+Enter')

    await page.getByRole('button', { name: 'Tamanho XL' }).click()
    await page.getByRole('button', { name: 'Centralizar texto' }).click()

    await page.getByRole('button', { name: 'Selecionar' }).click()
    await page.mouse.dblclick(x2, y1)
    const editor2 = page.getByLabel('Texto no canvas')
    await editor2.fill('Combo base')
    await editor2.press('Control+Enter')

    await page.getByRole('button', { name: 'Seta', exact: true }).click()
    await page.mouse.click(x1 + 40, y1 + 20)
    await page.mouse.click(x2 + 10, y1 + 12)

    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()

    const saved = decodeCanvas(await readFile(fixture.path, 'utf8'))
    expect(saved.ok).toBe(true)
    if (saved.ok) {
      const entities = Object.values(saved.document.entities)
      const texts = entities.filter((e) => e.kind === 'text')
      const connectors = entities.filter((e) => e.kind === 'connector')
      expect(texts).toHaveLength(2)
      expect(texts.find((t) => t.text === 'Combate')).toMatchObject({ size: 'xl', align: 'center', font: 'hand' })
      expect(texts.find((t) => t.text === 'Combo base')).toBeTruthy()
      expect(connectors).toHaveLength(1)
    }

    await page.reload()
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
