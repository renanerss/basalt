import { expect, test } from 'vitest'
import type { KanbanEntity } from '../../src/domain/canvas'
import { layoutKanban } from '../../src/renderer/kanban/layout'

test('clips four columns and scrolls each column independently', () => {
  const ids = ['A', 'B', 'C', 'D']
  const entity: KanbanEntity = {
    id: 'board', kind: 'kanban', title: 'Fluxo', box: { x: 40, y: 70, width: 720, height: 440 },
    content: { columnIds: ids, columns: Object.fromEntries(ids.map(id => [
      id, { id, title: id, cardIds: Array.from({ length: 16 }, (_, i) => id + i) },
    ])), cards: {} },
  }
  const initial = layoutKanban(entity, { scrollX: 0, scrollYByColumn: new Map() })
  const shifted = layoutKanban(entity, { scrollX: 230, scrollYByColumn: new Map([['B', 136]]) })
  expect(initial.columns[0].id).toBe('A')
  expect(shifted.columns[0].id).toBe('B')
  expect(shifted.columns[0].cards[0].id).toBe('B2')
  expect(shifted.columns.find(c => c.id === 'C')?.cards.map(c => c.id))
    .toEqual(initial.columns.find(c => c.id === 'C')?.cards.map(c => c.id))
  for (const column of shifted.columns) {
    expect(column.clip.x).toBeGreaterThanOrEqual(shifted.clip.x)
    expect(column.clip.x + column.clip.width).toBeLessThanOrEqual(shifted.clip.x + shifted.clip.width)
    expect(column.cards[0].box.y + column.cards[0].box.height).toBeGreaterThan(column.clip.y)
  }
})
