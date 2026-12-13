import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createEmptyCanvas, decodeCanvas, type KanbanEntity } from '../../src/domain/canvas'
import { temporaryCanvas } from './helpers'

function board(id: string, x: number): KanbanEntity {
  return { id, kind: 'kanban', title: 'Kanban ' + id, box: { x, y: 0, width: 720, height: 440 },
    content: { columnIds: ['a', 'b', 'c'],
      columns: { a: { id: 'a', title: 'A fazer', cardIds: ['same'] },
        b: { id: 'b', title: 'Em andamento', cardIds: [] }, c: { id: 'c', title: 'Concluído', cardIds: [] } },
      cards: { same: { id: 'same', title: 'Cartão ' + id, description: 'Descrição ' + id } } } }
}

test('drops a card within one widget and cancels a second drag with Esc', async () => {
  const first = board('primeiro', 0), second = board('segundo', 820)
  const fixture = await temporaryCanvas({ ...createEmptyCanvas(), order: [first.id, second.id],
    entities: { [first.id]: first, [second.id]: second } })
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await canvas.boundingBox())!
    const zoom = parseInt(await page.getByTestId('zoom').innerText()) / 100
    const x = bounds.x + bounds.width / 2 + (820 - 770 + 60) * zoom
    const y = bounds.y + bounds.height / 2 + (38 - 220) * zoom
    await page.mouse.dblclick(x, y)
    const widget = page.getByTestId('kanban-overlay')
    await expect(widget.getByRole('heading', { name: 'Kanban segundo' })).toBeVisible()
    const column = widget.locator('[data-column-id="b"]')
    async function drag(destination: string, cancel = false) {
      const grip = (await widget.locator('[data-drag-handle]').boundingBox())!
      const target = (await widget.locator('[data-column-id="' + destination + '"] [data-column-scroll]').boundingBox())!
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
      await page.mouse.down()
      await page.mouse.move(target.x + target.width / 2, target.y + 20, { steps: 8 })
      await expect(page.locator('.drop-marker')).toBeVisible()
      if (cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
    }
    await drag('b')
    await expect(column.getByRole('button', { name: 'Cartão segundo' })).toBeVisible()
    await expect.poll(() => column.locator('[data-card-id="same"]').evaluate(el => el.getAnimations().length)).toBe(0)
    await drag('c', true)
    await expect(column.getByRole('button', { name: 'Cartão segundo' })).toBeVisible()
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: /^Salvo$/ })).toBeVisible()
    const result = decodeCanvas(await readFile(fixture.path, 'utf8'))
    if (!result.ok) throw new Error(result.code)
    expect(result.document.entities.primeiro).toEqual(first)
    expect(result.document.entities.segundo).toMatchObject({ box: second.box,
      content: { columns: { a: { cardIds: [] }, b: { cardIds: ['same'] }, c: { cardIds: [] } } } })
  } finally {
    await app.close()
    await fixture.dispose()
  }
})

test('animates affected cards on valid drop and skips animation on cancel, invalid drop or reduced motion', async () => {
  const item = board('anim', 0)
  item.content.columns.a.cardIds.push('extra')
  item.content.cards.extra = { id: 'extra', title: 'Cartão extra', description: '' }
  const fixture = await temporaryCanvas({ ...createEmptyCanvas(), order: [item.id], entities: { [item.id]: item } })
  const app = await fixture.launch()
  try {
    const page = await app.firstWindow()
    const canvas = page.getByTestId('canvas-surface')
    await expect(canvas).toHaveAttribute('data-renderer', 'webgl')
    const bounds = (await canvas.boundingBox())!
    await page.mouse.dblclick(bounds.x + bounds.width / 2 - 200, bounds.y + bounds.height / 2 - 180)
    const widget = page.getByTestId('kanban-overlay')
    await expect(widget).toBeVisible()

    async function dragTo(destination: string | null, cancel = false) {
      const grip = (await widget.locator('[data-card-id="same"] [data-drag-handle]').boundingBox())!
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
      await page.mouse.down()
      if (destination) {
        const target = (await widget.locator('[data-column-id="' + destination + '"] [data-column-scroll]').boundingBox())!
        await page.mouse.move(target.x + target.width / 2, target.y + 20, { steps: 6 })
        await expect(page.locator('.drop-marker')).toBeVisible()
      } else {
        await page.mouse.move(bounds.x + 12, bounds.y + 12, { steps: 6 })
      }
      if (cancel) await page.keyboard.press('Escape')
      await page.mouse.up()
    }

    const card = widget.locator('[data-card-id="same"]')
    await dragTo('b')
    await expect.poll(() => card.evaluate(el => el.getAnimations().length)).toBeGreaterThan(0)
    await expect.poll(() => card.evaluate(el => el.getAnimations().length)).toBe(0)

    await dragTo('c', true)
    expect(await card.evaluate(el => el.getAnimations().length)).toBe(0)

    await dragTo(null)
    expect(await card.evaluate(el => el.getAnimations().length)).toBe(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await dragTo('c')
    await expect(widget.locator('[data-column-id="c"] [data-card-id="same"]')).toBeVisible()
    expect(await card.evaluate(el => el.getAnimations().length)).toBe(0)
  } finally {
    await app.close()
    await fixture.dispose()
  }
})
