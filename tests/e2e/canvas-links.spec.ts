import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createEmptyCanvas, decodeCanvas, type CanvasDocument, type Point } from '../../src/domain/canvas'
import { canvasPoint, temporaryCanvas } from './helpers'

test('anchors an arrow, deletes and restores it with its endpoint, and reopens', async () => {
  const fixture = await temporaryCanvas()
  let app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await surface.boundingBox())!
    const x = bounds.x + bounds.width / 2 - 250
    const y = bounds.y + bounds.height / 2 - 80
    await page.getByRole('button', { name: 'Retângulo', exact: true }).click()
    await page.mouse.click(x, y)
    await page.getByRole('button', { name: 'Elipse', exact: true }).click()
    await page.mouse.click(x + 300, y)
    await page.getByRole('button', { name: 'Seta', exact: true }).click()
    await page.mouse.click(x + 150, y + 55)
    await page.mouse.click(x + 311, y + 55)
    await page.mouse.click(x + 221, y + 55)
    await expect(surface).toHaveAttribute('data-selected-connector', /.+/)
    await page.mouse.move(x + 380, y + 55)
    await page.mouse.down()
    await page.mouse.move(x + 413, y + 90, { steps: 6 })
    await page.mouse.up()
    await page.keyboard.press('Delete')
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()
    const decoded = decodeCanvas(await readFile(fixture.path, 'utf8'))
    if (!decoded.ok) throw new Error(decoded.code)
    const [rectangle, ellipse, arrow] = decoded.document.order
    expect(decoded.document.entities[arrow]).toMatchObject({ kind: 'connector',
      start: { itemId: rectangle, side: 'east' }, end: { itemId: ellipse, side: 'west' } })
    expect(decoded.document.entities[ellipse]).toMatchObject({
      box: { x: x + 333 - bounds.width / 2, y: y + 35 - bounds.y - bounds.height / 2, width: 160, height: 110 },
    })
    await app.close()
    app = await fixture.launch()
    await expect((await app.firstWindow()).getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('drags, reconnects both ends and discards cancelled arrow previews at fractional DPI', async () => {
  const document: CanvasDocument = { ...createEmptyCanvas(), order: ['a', 'b', 'c'], entities: {
    a: { id: 'a', kind: 'shape', shape: 'rectangle', box: { x: 0, y: 0, width: 120, height: 80 } },
    b: { id: 'b', kind: 'shape', shape: 'ellipse', box: { x: 260, y: 0, width: 120, height: 80 } },
    c: { id: 'c', kind: 'note', text: 'Destino', box: { x: 200, y: 220, width: 120, height: 90 } },
  } }
  const fixture = await temporaryCanvas(document)
  const app = await fixture.launch(fixture.path, ['--force-device-scale-factor=1.25'])
  try {
    const page = await app.firstWindow()
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-draws', /[1-9]/)
    const move = async (point: Point) => {
      const screen = await canvasPoint(page, point)
      await page.mouse.move(screen.x, screen.y, { steps: 8 })
    }
    const link = async () => {
      const parsed = decodeCanvas(await readFile(fixture.path, 'utf8'))
      if (!parsed.ok) throw new Error(parsed.code)
      return parsed.document.entities[parsed.document.order[3]] ?? null
    }
    const tool = () => page.getByRole('button', { name: 'Seta', exact: true }).click()
    await tool()
    await move({ x: 117, y: 40 })
    await page.mouse.down()
    await move({ x: 253, y: 40 })
    await expect(surface).toHaveAttribute('data-connector-snap', 'b:west')
    await page.mouse.up()
    const id = await surface.getAttribute('data-selected-connector')
    expect(id).toBeTruthy()
    await expect.poll(link).toMatchObject({ id, start: { itemId: 'a' }, end: { itemId: 'b' } })
    await move({ x: 260, y: 40 })
    await page.mouse.down()
    await move({ x: 260, y: 224 })
    await expect(surface).toHaveAttribute('data-connector-snap', 'c:north')
    await page.mouse.up()
    await expect.poll(link).toMatchObject({ id, end: { itemId: 'c', side: 'north' } })
    await move({ x: 120, y: 40 })
    await page.mouse.down()
    await move({ x: 321, y: 78 })
    await page.mouse.up()
    await expect.poll(link).toMatchObject({ id, start: { itemId: 'b', side: 'south' } })
    for (const cancel of ['escape', 'release', 'outside']) {
      await move({ x: 320, y: 80 })
      if (cancel === 'release') {
        await surface.evaluate(el => el.addEventListener('pointerdown',
          event => { (el as unknown as { __lastPointerId?: number }).__lastPointerId = (event as PointerEvent).pointerId },
          { once: true }))
      }
      await page.mouse.down()
      await move(cancel === 'outside' ? { x: 445, y: 160 } : { x: 116, y: 40 })
      if (cancel === 'escape') await page.keyboard.press('Escape')
      if (cancel === 'release') {
        await surface.evaluate(el => el.parentElement!.releasePointerCapture((el as unknown as { __lastPointerId: number }).__lastPointerId))
        await move({ x: 115, y: 40 })
      }
      await page.mouse.up()
      await expect(surface).not.toHaveAttribute('data-connector-snap', /.+/)
    }
    await page.keyboard.press('Control+z')
    await expect.poll(link).toMatchObject({ id, start: { itemId: 'a' }, end: { itemId: 'c' } })
    await page.keyboard.press('Control+y')
    await expect.poll(link).toMatchObject({ id, start: { itemId: 'b' }, end: { itemId: 'c' } })
    await tool()
    await move({ x: 117, y: 40 })
    await page.mouse.down()
    await page.mouse.up()
    await move({ x: 204, y: 260 })
    await page.mouse.down()
    await page.mouse.up()
    await expect(surface).toHaveAttribute('data-tool', 'select')
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
