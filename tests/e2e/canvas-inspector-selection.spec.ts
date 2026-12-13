import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decodeCanvas } from '../../src/domain/canvas'
import { canvasPoint, temporaryCanvas } from './helpers'

test('supports empty state, drag-shapes with text & colors, marquee duplicate/backspace, undo/redo buttons, zoom dock and .cnv persistence', async () => {
  const fixture = await temporaryCanvas()
  const path = join(fixture.dir, 'Basalt Cena.cnv')
  let app = await fixture.launch(null)
  try {
    const page = await app.firstWindow()
    const surface = page.getByTestId('canvas-surface')
    await expect(surface).toHaveAttribute('data-renderer', 'webgl')
    await expect(surface).toHaveAttribute('data-draws', /[1-9]/)
    await expect(page.getByTestId('empty-state')).toBeVisible()

    const undoBtn = page.getByRole('button', { name: 'Desfazer' })
    const redoBtn = page.getByRole('button', { name: 'Refazer' })
    await expect(undoBtn).toBeDisabled()
    await expect(redoBtn).toBeDisabled()

    // Toolbar places Texto in 2nd position right below Selecionar
    const toolbarButtons = page.getByRole('toolbar', { name: 'Ferramentas do canvas' }).getByRole('button')
    await expect(toolbarButtons.nth(0)).toHaveAccessibleName('Selecionar')
    await expect(toolbarButtons.nth(1)).toHaveAccessibleName('Texto')

    // Pressing 'a' (or other tool shortcuts) never paints a focus outline around the canvas viewport
    await surface.focus()
    await page.keyboard.press('a')
    expect(await surface.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
    await page.keyboard.press('r')
    await expect(page.getByRole('button', { name: 'Retângulo' })).toHaveAttribute('aria-pressed', 'true')
    const r1 = await canvasPoint(page, { x: -80, y: -60 })
    const r2 = await canvasPoint(page, { x: 140, y: 70 })
    await page.mouse.move(r1.x, r1.y)
    await page.mouse.down()
    await page.mouse.move(r2.x, r2.y, { steps: 6 })
    await page.mouse.up()

    await expect(page.getByTestId('empty-state')).toHaveCount(0)
    await expect(undoBtn).toBeEnabled()

    await page.getByRole('button', { name: 'Cor Coral' }).click()
    const rectCenter = await canvasPoint(page, { x: 30, y: 5 })
    await page.mouse.dblclick(rectCenter.x, rectCenter.y)
    const shapeEditor = page.getByRole('textbox', { name: 'Texto da forma' })
    await shapeEditor.fill('Núcleo Basalt')
    await shapeEditor.press('Control+Enter')

    // Add a note with 'n' and connect it to the rectangle with 'a'
    await page.keyboard.press('n')
    const notePt = await canvasPoint(page, { x: -320, y: -55 })
    await page.mouse.click(notePt.x, notePt.y)
    const noteEditor = page.getByRole('textbox', { name: 'Texto da nota' })
    await noteEditor.fill('Ideia inicial')
    await noteEditor.press('Control+Enter')

    await page.keyboard.press('a')
    const fromEast = await canvasPoint(page, { x: -165, y: 5 })
    const toWest = await canvasPoint(page, { x: -75, y: 5 })
    await page.mouse.move(fromEast.x, fromEast.y)
    await page.mouse.down()
    await page.mouse.move(toWest.x, toWest.y, { steps: 6 })
    await page.mouse.up()

    // Marquee select all 3 entities (note, rectangle, connector)
    await page.keyboard.press('v')
    const m1 = await canvasPoint(page, { x: -360, y: -100 })
    const m2 = await canvasPoint(page, { x: 180, y: 120 })
    await page.mouse.move(m1.x, m1.y)
    await page.mouse.down()
    await page.mouse.move(m2.x, m2.y, { steps: 8 })
    await page.mouse.up()

    await expect(page.getByTestId('selection')).toHaveAttribute('data-selection-count', '3')

    // Duplicate via inspector button, undo/redo via top bar buttons, then delete duplicate with Backspace
    await page.getByRole('button', { name: 'Duplicar seleção' }).click()
    await expect(page.getByTestId('selection')).toHaveAttribute('data-selection-count', '2')
    await undoBtn.click()
    await expect(redoBtn).toBeEnabled()
    await redoBtn.click()

    // Backspace works even after clicking a UI button
    await page.keyboard.press('Backspace')
    await expect(page.getByTestId('selection')).toHaveCount(0)

    // Interactive Zoom Dock & Shortcuts dialog
    await page.getByRole('button', { name: 'Aumentar zoom' }).click()
    await expect.poll(async () => await page.getByTestId('zoom').textContent()).not.toBe('100%')
    await page.getByRole('button', { name: 'Resetar zoom para 100%' }).click()
    await expect(page.getByTestId('zoom')).toHaveText('100%')
    await page.getByRole('button', { name: 'Enquadrar cena' }).click()

    await page.getByRole('button', { name: 'Atalhos de teclado' }).click()
    await expect(page.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible()
    await page.getByRole('button', { name: 'Fechar atalhos' }).click()
    await expect(page.getByRole('dialog', { name: 'Atalhos de teclado' })).toHaveCount(0)

    // Save & reopen .cnv to verify persistence
    await app.evaluate(({ dialog }, destination) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination })
    }, path)
    await page.getByRole('button', { name: 'Salvar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()

    const decoded = decodeCanvas(await readFile(path, 'utf8'))
    if (!decoded.ok) throw new Error(decoded.code)
    expect(decoded.document.version).toBe(2)
    expect(decoded.document.order).toHaveLength(3)
    const shapes = Object.values(decoded.document.entities).filter((e) => e.kind === 'shape')
    expect(shapes).toEqual([
      expect.objectContaining({
        kind: 'shape',
        shape: 'rectangle',
        color: 'coral',
        text: 'Núcleo Basalt',
      }),
    ])
    expect(shapes[0].box.width).toBeGreaterThan(200)

    await app.close()
    app = await fixture.launch(path)
    const reopened = await app.firstWindow()
    await expect(reopened.getByTestId('canvas-surface')).toHaveAttribute('data-draws', /[1-9]/)
    await expect(reopened.getByTestId('empty-state')).toHaveCount(0)
  } finally {
    await app.close().catch(() => undefined)
    await fixture.dispose()
  }
})
