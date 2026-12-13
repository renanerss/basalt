import { expect, test } from '@playwright/test'
import { layoutKanban } from '../../src/renderer/kanban/layout'
import { readFile } from 'node:fs/promises'
import { createEmptyCanvas, decodeCanvas, type KanbanEntity } from '../../src/domain/canvas'
import { canvasPoint, temporaryCanvas } from './helpers'

test('creates and edits a Kanban inside the canvas and projects it during pan and zoom', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await canvas.boundingBox())!
    const x = bounds.x + 180, y = bounds.y + 160
    await page.getByRole('button', { name: 'Kanban', exact: true }).click()
    await page.mouse.click(x, y)
    await page.mouse.dblclick(x + 40, y + 24)
    const widget = page.getByTestId('kanban-overlay')
    await expect(widget).toBeVisible()
    await widget.getByRole('button', { name: 'Editar título do Kanban' }).click()
    const title = widget.getByRole('textbox', { name: 'Título do Kanban' })
    await title.fill('Planejamento')
    await title.press('Enter')
    await widget.getByRole('button', { name: /Novo cartão/ }).first().click()
    const panel = page.getByRole('complementary', { name: 'Novo cartão' })
    await panel.getByLabel('Título').fill('')
    await page.mouse.move(bounds.x + 108, bounds.y + bounds.height / 2)
    await page.mouse.wheel(0, 1300)
    await expect(page.getByTestId('zoom')).toHaveText('50%')
    await expect(panel.getByRole('alert')).toHaveText('Informe um título.')
    await panel.getByLabel('Título').fill('Entrega 🧪')
    await panel.getByLabel('Descrição').fill('Ação\nlinha 2')
    const beforePan = (await widget.boundingBox())!
    await page.mouse.down({ button: 'middle' })
    await page.mouse.move(bounds.x + 28, bounds.y + bounds.height / 2 + 20, { steps: 5 })
    await page.mouse.up({ button: 'middle' })
    expect((await widget.boundingBox())!.x).toBeCloseTo(beforePan.x - 80, 0)
    await page.mouse.wheel(0, 400)
    await expect(widget).toHaveCount(0)
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()
    const result = decodeCanvas(await readFile(fixture.path, 'utf8'))
    if (!result.ok) throw new Error(result.code)
    const board = result.document.entities[result.document.order[0]]
    if (board.kind !== 'kanban') throw new Error('Expected a Kanban')
    expect(board.title).toBe('Planejamento')
    expect(Object.values(board.content.cards)).toEqual([
      expect.objectContaining({ title: 'Entrega 🧪', description: 'Ação\nlinha 2' }),
    ])
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('keeps draft typing separate from scene undo and confirms deletion of a populated column', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-draws', /[1-9]/)
    const bounds = (await canvas.boundingBox())!
    const x = bounds.x + 180, y = bounds.y + 160
    await page.getByRole('button', { name: 'Kanban', exact: true }).click()
    await page.mouse.click(x, y)
    await page.mouse.dblclick(x + 40, y + 24)
    const widget = page.getByTestId('kanban-overlay')
    const firstColumn = widget.locator('[data-column-id]').first()
    const secondColumn = widget.locator('[data-column-id]').nth(1)
    await firstColumn.getByRole('button', { name: /Novo cartão/ }).click()
    const newPanel = page.getByRole('complementary', { name: 'Novo cartão' })
    await newPanel.getByLabel('Título').fill('Primeiro')
    await newPanel.getByRole('button', { name: 'Criar cartão', exact: true }).click()
    await firstColumn.getByRole('button', { name: 'Primeiro' }).click()
    const panel = page.getByRole('complementary', { name: 'Editar cartão' })
    await panel.getByLabel('Título').fill('Segundo')
    await panel.getByRole('button', { name: 'Confirmar edição' }).click()
    await firstColumn.getByRole('button', { name: 'Segundo' }).click()
    await panel.getByRole('button', { name: 'Confirmar edição' }).focus()
    await page.keyboard.press('Control+z')
    await expect(firstColumn.getByRole('button', { name: 'Segundo' })).toBeVisible({ timeout: 1000 })
    await panel.getByRole('button', { name: 'Cancelar' }).click()
    await page.keyboard.press('Control+z')
    await expect(firstColumn.getByRole('button', { name: 'Primeiro' })).toBeVisible()

    await secondColumn.getByRole('button', { name: /Novo cartão/ }).click()
    await newPanel.getByLabel('Título').fill('Ainda em edição')
    await secondColumn.getByRole('button', { name: 'Opções da coluna' }).click()
    await secondColumn.getByRole('button', { name: 'Excluir coluna', exact: true }).click()
    const confirm = page.getByRole('alertdialog', { name: 'Excluir coluna com cartões' })
    await expect(confirm).toContainText('1 cartão', { timeout: 1000 })
    await confirm.getByRole('button', { name: 'Cancelar' }).click()
    await expect(secondColumn.getByRole('button', { name: 'Ainda em edição' })).toBeVisible()
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('keeps Kanban columns, cards and scroll positions across edit modes at fractional DPI', async ({}, testInfo) => {
  const ids = ['backlog', 'ready', 'doing', 'done']
  const board: KanbanEntity = {
    id: 'flow', kind: 'kanban', title: 'Fluxo da equipe', box: { x: 0, y: 0, width: 720, height: 440 },
    content: { columnIds: ids, columns: Object.fromEntries(ids.map(id => [id, {
      id, title: 'Coluna ' + id, cardIds: Array.from({ length: 12 }, (_, i) => id + i),
    }])), cards: {} },
  }
  for (const column of Object.values(board.content.columns)) {
    for (const id of column.cardIds) board.content.cards[id] = { id, title: 'Cartão ' + id, description: 'Descrição da tarefa' }
  }
  const fixture = await temporaryCanvas({ ...createEmptyCanvas(), order: [board.id], entities: { [board.id]: board } })
  const app = await fixture.launch(fixture.path, ['--force-device-scale-factor=1.25'])
  try {
    const page = await app.firstWindow()
    await expect(page.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await expect(page.getByTestId('zoom')).toHaveText('100%')
    expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(1.25)
    const origin = await canvasPoint(page, board.box)
    const clip = { x: Math.round(origin.x), y: Math.round(origin.y), width: 720, height: 440 }
    const widget = page.getByTestId('kanban-overlay')
    const scroll = widget.locator('.board-scroll')
    const ready = widget.locator('[data-column-id="ready"] [data-column-scroll]')
    async function capture(name: string) {
      const png = await page.screenshot({ clip, scale: 'css', path: testInfo.outputPath(name + '.png') })
      return png.toString('base64')
    }
    await capture('kanban-antes')
    await page.mouse.dblclick(origin.x + 40, origin.y + 20)
    await expect(widget).toBeVisible()
    await scroll.evaluate(el => { el.scrollLeft = 230 })
    await ready.evaluate(el => { el.scrollTop = 136 })
    await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeCloseTo(230, 0)
    await expect.poll(() => ready.evaluate(el => el.scrollTop)).toBeCloseTo(136, 0)
    const model = layoutKanban(board, { scrollX: 230, scrollYByColumn: new Map([['ready', 136]]) })
    const card = model.columns.find(column => column.id === 'ready')!.cards[0]
    const activeBox = await widget.locator('[data-card-id="' + card.id + '"]').boundingBox()
    expect(activeBox).not.toBeNull()
    expect(Math.abs(activeBox!.y - origin.y - card.box.y)).toBeLessThanOrEqual(2)
    expect(Math.abs(activeBox!.x - origin.x - card.box.x)).toBeLessThanOrEqual(2)
    const active = await capture('kanban-ativo-rolado')
    await widget.getByRole('button', { name: 'Fechar edição do Kanban' }).click()
    await expect(widget).toHaveCount(0)
    const passive = await capture('kanban-passivo-rolado')
    const match = await app.evaluate(({ nativeImage }, { images, points }) => {
      const pixels = images.map(image => nativeImage.createFromBuffer(Buffer.from(image, 'base64')))
      return points.map(({ x, y }) => {
        const samples = pixels.map(image => {
          const { width } = image.getSize()
          const index = (y * width + x) * 4
          return [...image.toBitmap().subarray(index, index + 3)]
        })
        return samples[0].every((channel, index) => Math.abs(channel - samples[1][index]) <= 3)
      })
    }, { images: [active, passive], points: [{ x: 709, y: 35 }, { x: 65, y: 112 }, { x: 135, y: 174 }] })
    expect(match).toEqual([true, true, true])
    await page.mouse.dblclick(origin.x + 40, origin.y + 20)
    await expect(widget).toBeVisible()
    await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeCloseTo(230, 0)
    await expect.poll(() => ready.evaluate(el => el.scrollTop)).toBeCloseTo(136, 0)
    await page.mouse.move(origin.x - 20, origin.y + 180)
    await page.mouse.wheel(0, Math.log(1 / 0.49) / 0.0015)
    await expect(page.getByTestId('zoom')).toHaveText('49%')
    await expect(widget).toHaveCount(0)
    await capture('kanban-detalhado-49')
    await page.mouse.wheel(0, Math.log(0.49 / 0.34) / 0.0015)
    await expect(page.getByTestId('zoom')).toHaveText('34%')
    await capture('kanban-compacto-34')
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('animates Kanban controls on enter and exit unless reduced motion is preferred', async () => {
  const fixture = await temporaryCanvas()
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await canvas.boundingBox())!
    const x = bounds.x + 180, y = bounds.y + 160
    await page.getByRole('button', { name: 'Kanban', exact: true }).click()
    await page.mouse.click(x, y)
    const widget = page.getByTestId('kanban-overlay')
    const closeButton = widget.getByRole('button', { name: 'Fechar edição do Kanban' })

    await page.mouse.dblclick(x + 40, y + 24)
    await expect(widget).toBeVisible()
    await expect.poll(() => closeButton.evaluate(el => el.getAnimations().length)).toBeGreaterThan(0)
    await expect.poll(() => closeButton.evaluate(el => el.getAnimations().length)).toBe(0)

    await closeButton.click()
    await expect(widget).toHaveAttribute('data-closing', '')
    expect(await widget.evaluate(el => (el as HTMLElement).inert)).toBe(true)
    await expect.poll(() => closeButton.evaluate(el => el.getAnimations().length)).toBeGreaterThan(0)
    await expect(widget).toHaveCount(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.mouse.dblclick(x + 40, y + 24)
    await expect(widget).toBeVisible()
    expect(await closeButton.evaluate(el => el.getAnimations().length)).toBe(0)
    await closeButton.click()
    await expect(widget).toHaveCount(0)
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
