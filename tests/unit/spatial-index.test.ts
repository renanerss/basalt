import { expect, test } from 'vitest'
import { createSpatialIndex } from '../../src/canvas/spatial-index'
import { createEmptyCanvas, type NoteEntity } from '../../src/domain/canvas'
import { makePerfCanvas } from './canvas-fixture'

test('queries overlapping objects in paint order and updates bounds', () => {
  const note = (id: string, x: number): NoteEntity => ({
    id, kind: 'note', text: id, box: { x, y: 10, width: 20, height: 20 },
  })
  const back = note('back', 5)
  const front = note('front', 15)
  const document = { ...createEmptyCanvas(), order: ['back', 'front', 'far'],
    entities: { front, far: note('far', 500), back } }
  const view = { x: 0, y: 0, width: 30, height: 30 }
  const index = createSpatialIndex(document)
  expect(index.query(view)).toEqual(['back', 'front'])
  index.update({ ...document, entities: { ...document.entities, front: note('front', 100) } }, ['front'])
  expect(index.query(view)).toEqual(['back'])
  expect(index.query(view, new Map([['front', front.box]]))).toEqual(['back', 'front'])
})

test.each([[10000, 3998, 3000, 250], [50000, 19998, 15000, 1000]] as const)(
  'builds the specified %i-object scene and card counts', (size, shapes, others, cards) => {
    const document = makePerfCanvas(size)
    const entities = Object.values(document.entities)
    expect(document.order).toHaveLength(size)
    expect(entities.filter((item) => item.kind === 'shape')).toHaveLength(shapes)
    expect(entities.filter((item) => item.kind === 'note')).toHaveLength(others)
    expect(entities.filter((item) => item.kind === 'connector')).toHaveLength(others)
    const widgets = entities.filter((item) => item.kind === 'kanban')
    expect(widgets.map((item) => Object.keys(item.content.cards).length)).toEqual([cards, cards])
  },
)
