import { expect, test } from 'vitest'
import { createEmptyCanvas, decodeCanvas, encodeCanvas, type FrameEntity, type NoteEntity, type ShapeEntity } from '../../src/domain/canvas'
import { buildPastePayload, commitScene, createSceneHistory, redoScene, undoScene } from '../../src/domain/canvas-history'
import { computeGroupMove } from '../../src/domain/frames'

test('commits and reverses a move and resize as a single transaction', () => {
  const note: NoteEntity = { id: 'n', kind: 'note', box: { x: 0, y: 0, width: 160, height: 120 }, text: '' }
  const document = { ...createEmptyCanvas(), order: [note.id], entities: { [note.id]: note } }
  const initial = createSceneHistory(document)
  const box = { x: 40, y: 60, width: 210, height: 150 }
  const moved = commitScene(initial, { type: 'set-box', id: note.id, box })
  expect(moved.undo).toHaveLength(1)
  expect(moved.document.entities.n).toMatchObject({ box })
  expect(commitScene(moved, { type: 'set-box', id: note.id, box: { ...box } })).toBe(moved)
  const undone = undoScene(moved)
  expect(undone.document).toEqual(initial.document)
  expect(redoScene(undone).document).toEqual(moved.document)
  const edited = commitScene(undone, { type: 'set-note-text', id: note.id, text: 'Ação 🧪\nlinha 2' })
  expect(edited.redo).toHaveLength(0)
})

test('captures nested objects, moves them together, and preserves them when a frame is removed', () => {
  const note: NoteEntity = { id: 'note', kind: 'note', text: '', box: { x: 40, y: 40, width: 40, height: 40 } }
  const outer: FrameEntity = { id: 'outer', kind: 'frame', title: 'Principal', box: { x: 0, y: 0, width: 240, height: 240 } }
  const inner: FrameEntity = { ...outer, id: 'inner', box: { x: 20, y: 20, width: 100, height: 100 } }
  let state = createSceneHistory(createEmptyCanvas())
  for (const entity of [note, inner, outer]) state = commitScene(state, { type: 'add', entity })
  expect(state.document.entities.inner).toMatchObject({ parentId: 'outer' })
  expect(state.document.entities.note).toMatchObject({ parentId: 'inner' })
  const moved = commitScene(state, { type: 'set-box', id: 'outer', box: { ...outer.box, x: 10, y: -15 } })
  expect(moved.document.entities.note).toMatchObject({ parentId: 'inner', box: { x: 50, y: 25 } })
  expect(undoScene(moved).document).toEqual(state.document)
  const detached = commitScene(moved, { type: 'remove', id: 'outer' })
  expect(detached.document.entities.inner).not.toHaveProperty('parentId')
  expect(detached.document.entities.note).toEqual(moved.document.entities.note)
  expect(decodeCanvas(encodeCanvas(detached.document))).toMatchObject({ ok: true })
})

test('preserves the previous overlap while resizing and releases fully excluded objects', () => {
  const note: NoteEntity = { id: 'note', kind: 'note', text: '', box: { x: 140, y: 140, width: 40, height: 40 } }
  const frame: FrameEntity = { id: 'frame', kind: 'frame', title: 'Principal', box: { x: 0, y: 0, width: 240, height: 240 } }
  let state = createSceneHistory(createEmptyCanvas())
  for (const entity of [frame, note]) state = commitScene(state, { type: 'add', entity })
  state = commitScene(state, { type: 'set-box', id: 'frame', box: { ...frame.box, width: 160, height: 160 } })
  expect(state.document.entities.note).toMatchObject({ parentId: 'frame', box: note.box })
  state = commitScene(state, { type: 'set-box', id: 'frame', box: { ...frame.box, width: 120, height: 120 } })
  expect(state.document.entities.note).not.toHaveProperty('parentId')
  expect(state.document.entities.note).toMatchObject({ box: note.box })
})

test('reorders layers and supports undo/redo', () => {
  let history = createSceneHistory({
    format: 'cnv',
    version: 2,
    order: ['a', 'b', 'c'],
    entities: {
      a: { id: 'a', kind: 'note', box: { x: 0, y: 0, width: 100, height: 100 }, text: 'A' },
      b: { id: 'b', kind: 'note', box: { x: 20, y: 20, width: 100, height: 100 }, text: 'B' },
      c: { id: 'c', kind: 'note', box: { x: 40, y: 40, width: 100, height: 100 }, text: 'C' },
    },
  })
  history = commitScene(history, { type: 'reorder-layer', id: 'a', direction: 'front' })
  expect(history.document.order).toEqual(['b', 'c', 'a'])
  history = commitScene(history, { type: 'reorder-layer', id: 'a', direction: 'backward' })
  expect(history.document.order).toEqual(['b', 'a', 'c'])
  history = undoScene(history)
  expect(history.document.order).toEqual(['b', 'c', 'a'])
})

test('supports batch color, shape text, group move, paste with connectors, and remove-many', () => {
  const n1: NoteEntity = { id: 'n1', kind: 'note', box: { x: 20, y: 20, width: 80, height: 60 }, text: 'Origem' }
  const s1: ShapeEntity = { id: 's1', kind: 'shape', shape: 'rectangle', box: { x: 160, y: 20, width: 100, height: 60 } }
  let state = createSceneHistory(createEmptyCanvas())
  state = commitScene(state, { type: 'add', entity: n1 })
  state = commitScene(state, { type: 'add', entity: s1 })
  state = commitScene(state, { type: 'add', entity: { id: 'c1', kind: 'connector', start: { itemId: 'n1', side: 'east' }, end: { itemId: 's1', side: 'west' } } })
  expect(state.document.version).toBe(1)

  // Coloring & shape text promote to v2 and undo cleanly back to v1
  const colored = commitScene(state, { type: 'set-surface-color', ids: ['n1', 's1'], color: 'coral' })
  expect(colored.document.version).toBe(2)
  expect(colored.document.entities.n1).toMatchObject({ color: 'coral' })
  expect(colored.document.entities.s1).toMatchObject({ color: 'coral' })
  expect(undoScene(colored).document).toEqual(state.document)

  const withShapeText = commitScene(colored, { type: 'set-shape-text', id: 's1', text: 'Bloco central' })
  expect(withShapeText.document.entities.s1).toMatchObject({ text: 'Bloco central' })

  // Group move
  const boxes = computeGroupMove(withShapeText.document, ['n1', 's1'], 30, 40)
  const moved = commitScene(withShapeText, { type: 'set-boxes', boxes })
  expect(moved.document.entities.n1).toMatchObject({ box: { x: 50, y: 60, width: 80, height: 60 } })
  expect(moved.document.entities.s1).toMatchObject({ box: { x: 190, y: 60, width: 100, height: 60 } })

  // Duplicate / paste preserving internal connector
  let seq = 0
  const clones = buildPastePayload(moved.document, new Set(['n1', 's1']), { x: 24, y: 24 }, () => 'copy-' + (++seq))
  expect(clones).toHaveLength(3)
  const pasted = commitScene(moved, { type: 'paste-entities', entities: clones })
  expect(pasted.document.order).toHaveLength(6)
  expect(pasted.document.entities['copy-3']).toEqual({
    id: 'copy-3',
    kind: 'connector',
    start: { itemId: 'copy-1', side: 'east' },
    end: { itemId: 'copy-2', side: 'west' },
  })
  expect(decodeCanvas(encodeCanvas(pasted.document))).toMatchObject({ ok: true })

  // Remove-many deletes targets and attached connectors in a single transaction
  const afterRemove = commitScene(pasted, { type: 'remove-many', ids: ['copy-1', 'copy-2'] })
  expect(afterRemove.document.order).toEqual(['n1', 's1', 'c1'])
  expect(undoScene(afterRemove).document).toEqual(pasted.document)
})
