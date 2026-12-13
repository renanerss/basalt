import { expect, test, type Page } from '@playwright/test'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decodeCanvas, type CanvasDocument, type Point } from '../../src/domain/canvas'
import { canvasPoint, temporaryCanvas } from './helpers'

async function saved(path: string) {
  const result = decodeCanvas(await readFile(path, 'utf8'))
  if (!result.ok) throw new Error(result.code)
  return result.document
}

async function drag(page: Page, from: Point, to: Point) {
  const start = await canvasPoint(page, from)
  const end = await canvasPoint(page, to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 10 })
  await page.mouse.up()
}

test('edits frames, embeds local images and reopens a mixed v2 canvas offline', async ({}, testInfo) => {
  const v1 = { format: 'cnv', version: 1, order: ['note', 'shape', 'arrow', 'kanban'], entities: {
    note: { id: 'note', kind: 'note', box: { x: -150, y: -80, width: 100, height: 80 }, text: 'Nota inicial' },
    shape: { id: 'shape', kind: 'shape', box: { x: 20, y: -60, width: 90, height: 70 }, shape: 'ellipse' },
    arrow: { id: 'arrow', kind: 'connector', start: { itemId: 'note', side: 'east' }, end: { itemId: 'shape', side: 'west' } },
    kanban: { id: 'kanban', kind: 'kanban', box: { x: 150, y: 110, width: 320, height: 190 }, title: 'Tarefas',
      content: { columnIds: ['todo'], columns: { todo: { id: 'todo', title: 'A fazer', cardIds: [] } }, cards: {} } },
  } } satisfies CanvasDocument
  const fixture = await temporaryCanvas(v1)
  const source = join(fixture.dir, 'Imagem original.png')
  let app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(7000)
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-draws', /[1-9]/)
    await surface.focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Texto', exact: true })).toBeFocused()
    await page.keyboard.press('f')
    await drag(page, { x: -200, y: -140 }, { x: 130, y: 100 })
    const outer = (await page.getByTestId('selection').getAttribute('data-entity-id'))!
    await page.getByRole('textbox', { name: 'Título' }).fill('Planejamento')
    await page.getByRole('textbox', { name: 'Título' }).press('Enter')
    await page.keyboard.press('f')
    await drag(page, { x: -172, y: -102 }, { x: -32, y: 42 })
    const inner = (await page.getByTestId('selection').getAttribute('data-entity-id'))!
    await drag(page, { x: -188, y: -130 }, { x: -168, y: -110 })
    await page.keyboard.press('Control+s')
    await expect.poll(async () => {
      const note = (await saved(fixture.path)).entities.note
      if (note.kind !== 'note') return null
      return { parentId: note.parentId, x: Math.round(note.box.x), y: Math.round(note.box.y) }
    }).toEqual({ parentId: inner, x: -130, y: -60 })
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    await expect.poll(async () => (await saved(fixture.path)).entities.note).toMatchObject({ parentId: inner, box: v1.entities.note.box })

    const images = await page.evaluate(() => {
      const image = document.createElement('canvas')
      image.width = 64
      image.height = 40
      const context = image.getContext('2d')!
      context.fillStyle = '#517baa'
      context.fillRect(0, 0, 64, 40)
      return ['image/png', 'image/jpeg', 'image/webp'].map((mime) => ({ mime, data: image.toDataURL(mime).split(',')[1] }))
    })
    await writeFile(source, Buffer.from(images[0].data, 'base64'))
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 6000 }),
      page.getByRole('button', { name: 'Inserir imagem' }).click(),
    ])
    await chooser.setFiles(source)
    const selection = page.getByTestId('selection')
    await expect(selection).not.toHaveAttribute('data-entity-id', outer)
    const corner = (await page.getByTestId('resize-se').boundingBox())!
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2)
    await page.mouse.down()
    await page.mouse.move(corner.x + corner.width / 2 + 32, corner.y + corner.height / 2 + 20, { steps: 5 })
    await page.mouse.up()
    const resized = (await selection.boundingBox())!
    expect(resized.width).toBeGreaterThan(80)
    expect(resized.width / resized.height).toBeCloseTo(64 / 40, 1)
    const imageDestination = await canvasPoint(page, { x: 240, y: -35 })
    await page.mouse.move(resized.x + resized.width / 2, resized.y + resized.height / 2)
    await page.mouse.down()
    await page.mouse.move(imageDestination.x, imageDestination.y, { steps: 5 })
    await page.mouse.up()
    const dropAt = await canvasPoint(page, { x: -260, y: 100 })
    await surface.evaluate((element, { jpeg, dropAt }) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(atob(jpeg.data), (byte) => byte.charCodeAt(0))], 'Explorador.jpg', { type: jpeg.mime }))
      element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer,
        clientX: dropAt.x, clientY: dropAt.y }))
    }, { jpeg: images[1], dropAt })
    await surface.evaluate((element, webp) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(atob(webp.data), (byte) => byte.charCodeAt(0))], 'Colada.webp', { type: webp.mime }))
      element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }))
    }, images[2])
    await expect.poll(async () => Object.values((await saved(fixture.path)).entities).filter(({ kind }) => kind === 'image')).toHaveLength(3)

    await page.keyboard.press('p')
    const color = page.getByLabel('Cor', { exact: true })
    await color.fill('#aa3221')
    await page.getByLabel('Espessura').fill('8')
    await drag(page, { x: -122, y: 15 }, { x: -65, y: 32 })
    const start = await canvasPoint(page, { x: -220, y: 120 })
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 25, start.y + 15)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.keyboard.press('Control+s')
    await expect.poll(async () => Object.values((await saved(fixture.path)).entities).filter(({ kind }) => kind === 'stroke')).toHaveLength(1)
    const penStart = await canvasPoint(page, { x: 52, y: 62 })
    const penEnd = await canvasPoint(page, { x: 105, y: 78 })
    const input = await page.context().newCDPSession(page)
    await input.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...penStart,
      button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen', force: 0.25 })
    await input.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...penEnd,
      button: 'left', buttons: 1, pointerType: 'pen', force: 0.75 })
    await input.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...penEnd,
      button: 'left', clickCount: 1, pointerType: 'pen' })
    await input.detach()
    await page.keyboard.press('Control+s')
    await expect.poll(async () => Object.values((await saved(fixture.path)).entities).filter(({ kind }) => kind === 'stroke')).toHaveLength(2)
    const expected = await saved(fixture.path)
    expect(expected.version).toBe(2)
    expect(expected.entities[outer]).toMatchObject({ title: 'Planejamento' })
    expect(expected.entities[inner]).toMatchObject({ parentId: outer })
    expect(expected.entities.shape).toMatchObject({ parentId: outer })
    expect(expected.entities.arrow).toEqual(v1.entities.arrow)
    expect(expected.entities.kanban).toEqual(v1.entities.kanban)
    const embedded = Object.values(expected.entities).filter((entity) => entity.kind === 'image')
    expect(embedded).toEqual(images.map(({ mime, data }) => expect.objectContaining({ mime, data })))
    expect(embedded[0].box.width / embedded[0].box.height).toBeCloseTo(64 / 40)
    expect(embedded[0].box.x + embedded[0].box.width / 2).toBeCloseTo(240, 0)
    const [stroke, stylus] = Object.values(expected.entities).filter((entity) => entity.kind === 'stroke')
    expect(stroke).toMatchObject({ parentId: inner, color: '#aa3221', width: 8 })
    expect(stroke.points.length).toBeGreaterThan(5)
    expect(stroke.points.every((point) => point.pressure === undefined)).toBe(true)
    expect(stylus.points.map(({ pressure }) => pressure)).toEqual([0.25, 0.75])
    await app.close()
    await rm(source)

    app = await fixture.launch(fixture.path, ['--host-resolver-rules=MAP * ~NOTFOUND'])
    await app.context().setOffline(true)
    const reopened = await app.firstWindow()
    await expect(reopened.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    expect(await reopened.evaluate(() => navigator.onLine)).toBe(false)
    const loaded = await reopened.evaluate(async () => window.canvasDesktop.currentDocument())
    expect(loaded).toMatchObject({ ok: true, value: { document: expected } })
    await testInfo.attach('canvas-authoring', { body: await reopened.screenshot(), contentType: 'image/png' })
  } catch (error) {
    app.process().kill()
    throw error
  } finally {
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})
