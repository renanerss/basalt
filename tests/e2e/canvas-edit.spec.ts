import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { decodeCanvas } from '../../src/domain/canvas'
import { temporaryCanvas } from './helpers'

test('edits multiline notes and resizes shapes at fractional DPI, then reopens', async () => {
  const fixture = await temporaryCanvas()
  let app = await fixture.launch(fixture.path, ['--force-device-scale-factor=1.25'])
  try {
    const page = await app.firstWindow()
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-renderer', 'webgl')
    expect(await page.evaluate(() => window.devicePixelRatio)).toBeCloseTo(1.25, 2)
    const bounds = (await surface.boundingBox())!
    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    await page.getByRole('button', { name: 'Nota', exact: true }).click()
    await page.mouse.click(x, y)
    const editor = page.getByRole('textbox', { name: 'Texto da nota' })
    await editor.fill('Ação 🧪\nlinha 2')
    await page.mouse.wheel(0, -100)
    await expect(page.getByTestId('zoom')).not.toHaveText('100%')
    const editorBounds = (await editor.boundingBox())!
    expect(Math.abs(editorBounds.x - x)).toBeLessThan(2)
    expect(Math.abs(editorBounds.y - y)).toBeLessThan(2)
    await editor.press('Control+Enter')
    await page.mouse.move(x + 25, y + 25)
    await page.mouse.down()
    await page.mouse.move(x + 100, y + 62, { steps: 5 })
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect.poll(async () => Math.abs((await page.getByTestId('selection').boundingBox())!.x - x)).toBeLessThan(1)
    await page.mouse.move(x + 25, y + 25)
    await page.mouse.down()
    await page.mouse.move(x - 55, y + 45, { steps: 5 })
    await page.mouse.up()
    await page.getByRole('button', { name: 'Elipse', exact: true }).click()
    await page.mouse.click(x + 230, y - 90)
    const grip = (await page.getByTestId('resize-se').boundingBox())!
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(grip.x + grip.width / 2 + 56, grip.y + grip.height / 2 + 40, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()
    const decoded = decodeCanvas(await readFile(fixture.path, 'utf8'))
    if (!decoded.ok) throw new Error(decoded.code)
    const [note, shape] = decoded.document.order.map((id) => decoded.document.entities[id])
    expect(note).toMatchObject({ kind: 'note', text: 'Ação 🧪\nlinha 2',
      box: { x: expect.any(Number), y: expect.any(Number), width: 160, height: 120 } })
    if (note.kind !== 'note' || shape.kind !== 'shape') throw new Error('Invalid scene')
    expect(note.box.x).toBeCloseTo(-80 / Math.exp(0.15), 0)
    expect(note.box.y).toBeCloseTo(20 / Math.exp(0.15), 0)
    expect(shape.box.width).toBeGreaterThan(200)
    expect(shape.box.height).toBeGreaterThan(140)
    await app.close()
    app = await fixture.launch()
    await expect((await app.firstWindow()).getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    expect(decodeCanvas(await readFile(fixture.path, 'utf8'))).toEqual(decoded)
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
