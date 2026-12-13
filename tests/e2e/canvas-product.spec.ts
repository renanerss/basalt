import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decodeCanvas, type CanvasDocument, type Point } from '../../src/domain/canvas'
import { deriveConnector } from '../../src/canvas/connector-geometry'
import { canvasPoint, temporaryCanvas } from './helpers'

async function readDocument(path: string): Promise<CanvasDocument> {
  const result = decodeCanvas(await readFile(path, 'utf8'))
  if (!result.ok) throw new Error(result.code)
  return result.document
}

async function insert(page: Page, tool: string, point: Point) {
  await page.getByRole('button', { name: tool, exact: true }).click()
  const screen = await canvasPoint(page, point)
  await page.mouse.click(screen.x, screen.y)
}

async function moveObject(page: Page, start: Point, end: Point) {
  const from = await canvasPoint(page, start)
  const to = await canvasPoint(page, end)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}

test('creates, saves, closes and reopens the mixed Canvas Offline document', async ({}, testInfo) => {
  const fixture = await temporaryCanvas()
  const path = join(fixture.dir, 'Projeto com revisão.cnv')
  let app = await fixture.launch(null)
  try {
    const page = await app.firstWindow()
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-draws', /[1-9]/)
    expect(await page.evaluate(async () => window.canvasDesktop.currentDocument())).toMatchObject({
      ok: true, value: { document: { order: [], entities: {} }, fileName: null },
    })
    await insert(page, 'Nota', { x: -550, y: -246 })
    const noteEditor = page.getByRole('textbox', { name: 'Texto da nota' })
    await noteEditor.fill('Ação 🧪\nlinha 2')
    await noteEditor.press('Control+Enter')
    await insert(page, 'Retângulo', { x: -270, y: -246 })
    await insert(page, 'Elipse', { x: 30, y: -246 })
    await page.getByRole('button', { name: 'Seta', exact: true }).click()
    const arrowStart = await canvasPoint(page, { x: -399, y: -186 })
    const ellipseWest = await canvasPoint(page, { x: 35, y: -191 })
    await page.mouse.move(arrowStart.x, arrowStart.y)
    await page.mouse.down()
    await page.mouse.move(ellipseWest.x, ellipseWest.y, { steps: 8 })
    await expect(surface).toHaveAttribute('data-connector-snap', /:west$/)
    await page.mouse.up()
    await expect(surface).toHaveAttribute('data-selected-connector', /.+/)
    const ellipseHandle = await canvasPoint(page, { x: 30, y: -191 })
    const rectWest = await canvasPoint(page, { x: -265, y: -191 })
    await page.mouse.move(ellipseHandle.x, ellipseHandle.y)
    await page.mouse.down()
    await page.mouse.move(rectWest.x, rectWest.y, { steps: 8 })
    await expect(surface).toHaveAttribute('data-connector-snap', /:west$/)
    await page.mouse.up()
    await insert(page, 'Kanban', { x: -550, y: -30 })
    await insert(page, 'Kanban', { x: 185, y: 52 })
    const center = await canvasPoint(page, { x: 0, y: 0 })
    await page.mouse.move(center.x, center.y)
    await page.mouse.wheel(0, 100)
    await expect(page.getByTestId('zoom')).toHaveText('86%')
    await moveObject(page, { x: -195, y: -209 }, { x: -165, y: -178 })

    const first = await canvasPoint(page, { x: -465, y: -8 })
    await page.mouse.dblclick(first.x, first.y)
    const widget = page.getByTestId('kanban-overlay')
    await expect(widget).toBeVisible()
    const firstId = (await widget.getAttribute('data-entity-id'))!
    const header = (await widget.getByTestId('kanban-handle').boundingBox())!
    await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2)
    await page.mouse.down()
    await page.mouse.move(header.x + header.width / 2 + 52, header.y + header.height / 2 - 13, { steps: 8 })
    await page.mouse.up()
    await expect.poll(async () => (await widget.boundingBox())!.x).toBeGreaterThan(header.x + 50)
    await widget.getByRole('button', { name: 'Fechar edição do Kanban' }).click()

    const second = await canvasPoint(page, { x: 230, y: 72 })
    await page.mouse.dblclick(second.x, second.y)
    await expect(widget).toBeVisible()
    const secondId = (await widget.getAttribute('data-entity-id'))!
    expect(secondId).not.toBe(firstId)
    await widget.getByRole('button', { name: /Novo cartão/ }).first().click()
    const panel = page.getByRole('complementary', { name: 'Novo cartão' })
    await panel.getByLabel('Título').fill('Revisão final')
    await panel.getByLabel('Descrição').fill('Conferir acentos 🧪\nPublicar')
    await panel.getByRole('button', { name: 'Criar cartão', exact: true }).click()
    await widget.getByRole('button', { name: 'Fechar edição do Kanban' }).click()

    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
    }, path)
    await page.keyboard.press('Control+s')
    await expect(page).toHaveTitle(/Projeto com revisão\.cnv/)
    const expected = await readDocument(path)
    const [note, moved, ellipse, connection] = expected.order.map((id) => expected.entities[id])
    expect(note).toMatchObject({ kind: 'note', text: 'Ação 🧪\nlinha 2' })
    expect(ellipse).toMatchObject({ kind: 'shape', shape: 'ellipse' })
    expect(moved.kind).toBe('shape')
    if (moved.kind !== 'shape' || connection.kind !== 'connector') throw new Error('Unexpected scene')
    expect(moved.box.x).toBeCloseTo(-240, 0)
    expect(moved.box.y).toBeCloseTo(-215, 0)
    expect(connection).toMatchObject({ start: { itemId: note.id, side: 'east' }, end: { itemId: moved.id, side: 'west' } })
    expect(deriveConnector(expected, connection)?.end).toEqual({ x: moved.box.x, y: moved.box.y + moved.box.height / 2 })
    const untouched = expected.entities[firstId], edited = expected.entities[secondId]
    if (untouched.kind !== 'kanban' || edited.kind !== 'kanban') throw new Error('Missing widget')
    expect(untouched.box.x).toBeCloseTo(-550 + 52 / Math.exp(-0.15), 0)
    expect(Object.keys(untouched.content.cards)).toHaveLength(0)
    expect(Object.values(edited.content.cards)).toEqual([expect.objectContaining({
      title: 'Revisão final', description: 'Conferir acentos 🧪\nPublicar',
    })])

    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => (await readDocument(path)).entities[firstId]).toMatchObject({ box: { x: -550, y: -30 } })
    const reverted = (await readDocument(path)).entities[secondId]
    if (reverted.kind !== 'kanban') throw new Error('Missing widget after undo')
    expect(Object.keys(reverted.content.cards)).toHaveLength(0)
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+s')
    await expect.poll(() => readDocument(path)).toEqual(expected)

    await app.close()
    app = await fixture.launch(path)
    const reopened = await app.firstWindow()
    await expect(reopened.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await expect(reopened).toHaveTitle(/Projeto com revisão\.cnv/)
    const scene = await readDocument(path)
    expect(scene.order.map((id) => scene.entities[id].kind).sort()).toEqual(['connector', 'kanban', 'kanban', 'note', 'shape', 'shape'])
    expect(scene).toEqual(expected)
    const widgetPoint = await canvasPoint(reopened, { x: edited.box.x + 50, y: edited.box.y + 20 })
    await reopened.mouse.dblclick(widgetPoint.x, widgetPoint.y)
    await expect(reopened.getByTestId('kanban-overlay').getByRole('button', { name: 'Revisão final' })).toBeVisible()
    await reopened.screenshot({ path: testInfo.outputPath('cena-mista.png') })
    await testInfo.attach('mixed-scene', { body: await readFile(path), contentType: 'application/json' })
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
