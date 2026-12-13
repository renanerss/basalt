import { expect, test } from 'vitest'
import { createSpatialIndex } from '../../src/canvas/spatial-index'
import type { CanvasDocument } from '../../src/domain/canvas'
import { marqueeBox, queryMarqueeSelection, scaleTextDrag } from '../../src/renderer/canvas-gestures'
import { projectDrop } from '../../src/renderer/kanban/drop'

const columns = [{
  id: 'b', left: 100, right: 220, top: 0, bottom: 300,
  cards: [{ id: 'first', midY: 60 }, { id: 'second', midY: 150 }],
}]

test('projects order based on midpoints, including the empty part of a column', () => {
  expect(projectDrop({ x: 150, y: 40 }, columns, 'active')).toEqual({ columnId: 'b', index: 0 })
  expect(projectDrop({ x: 150, y: 100 }, columns, 'active')).toEqual({ columnId: 'b', index: 1 })
  expect(projectDrop({ x: 150, y: 240 }, columns, 'active')).toEqual({ columnId: 'b', index: 2 })
  expect(projectDrop({ x: 900, y: 240 }, columns, 'active')).toBeNull()
  expect(projectDrop({ x: 150, y: 360 }, columns, 'active')).toBeNull()
  expect(projectDrop({ x: 150, y: 100 }, columns, 'first')).toEqual({ columnId: 'b', index: 0 })
})

test('scales fontSize proportionally when dragging a text corner handle', () => {
  const initial = { x: 0, y: 0, width: 100, height: 40 }
  const scaled = scaleTextDrag(initial, 20, 100, 40, 'se')
  expect(scaled.box.width).toBe(200)
  expect(scaled.box.height).toBe(80)
  expect(scaled.fontSize).toBe(40)
})

test('marquee selects intersecting items without grabbing a surrounding frame unless strictly contained', () => {
  const doc: CanvasDocument = {
    format: 'cnv',
    version: 2,
    order: ['f1', 'n1', 's1'],
    entities: {
      f1: { id: 'f1', kind: 'frame', title: 'Sprint', box: { x: 0, y: 0, width: 500, height: 400 } },
      n1: { id: 'n1', kind: 'note', text: 'A', box: { x: 40, y: 40, width: 120, height: 90 }, parentId: 'f1' },
      s1: { id: 's1', kind: 'shape', shape: 'rectangle', box: { x: 220, y: 40, width: 120, height: 90 }, parentId: 'f1' },
    },
  }
  const index = createSpatialIndex(doc)
  // Dragging inside the frame touches n1 and s1, not the full frame f1
  expect(queryMarqueeSelection(marqueeBox({ x: 30, y: 30 }, { x: 260, y: 100 }), doc, index)).toEqual(['n1', 's1'])
  // Dragging around the entire frame includes f1 as well
  expect(queryMarqueeSelection(marqueeBox({ x: -10, y: -10 }, { x: 520, y: 420 }), doc, index)).toEqual(['f1', 'n1', 's1'])
})
