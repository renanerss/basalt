import { expect, test } from 'vitest'
import { createEmptyCanvas, type CanvasDocument, type ConnectorEntity } from '../../src/domain/canvas'
import { commitScene, createSceneHistory, redoScene, undoScene } from '../../src/domain/canvas-history'
import { worldToScreen } from '../../src/canvas/camera'
import { deriveConnector, pickConnectorAnchor } from '../../src/canvas/connector-geometry'
import { createSpatialIndex } from '../../src/canvas/spatial-index'

test('recomputes anchors during preview and restores endpoints, links and paint order', () => {
  const arrow: ConnectorEntity = { id: 'a1', kind: 'connector',
    start: { itemId: 'n', side: 'east' }, end: { itemId: 's', side: 'west' } }
  const document: CanvasDocument = { ...createEmptyCanvas(), order: ['a1', 'n', 's'],
    entities: { a1: arrow,
      n: { id: 'n', kind: 'note', text: '', box: { x: 0, y: 0, width: 100, height: 80 } },
      s: { id: 's', kind: 'shape', shape: 'rectangle', box: { x: 300, y: 30, width: 80, height: 40 } } } }
  const initial = createSceneHistory(document)
  expect(deriveConnector(document, arrow)?.start).toEqual({ x: 100, y: 40 })
  const box = { x: 40, y: 20, width: 110, height: 100 }
  expect(deriveConnector(document, arrow, new Map([['n', box]]))?.start).toEqual({ x: 150, y: 70 })
  const moved = commitScene(initial, { type: 'set-box', id: 'n', box })
  expect(deriveConnector(moved.document, arrow)?.start).toEqual({ x: 150, y: 70 })
  const index = createSpatialIndex(document)
  index.update(moved.document, ['n'])
  const view = { x: 149, y: 69, width: 2, height: 2 }
  expect(index.query(view)).toEqual(['a1', 'n'])
  const deleted = commitScene(moved, { type: 'remove', id: 'n' })
  expect(deleted.document.entities.a1).toBeUndefined()
  const deltas = deleted.undo.at(-1)!.deltas.map(({ id }) => id)
  index.update(deleted.document, deltas)
  expect(index.query(view)).toEqual([])
  const restored = undoScene(deleted)
  expect(restored.document).toEqual(moved.document)
  index.update(restored.document, deltas)
  expect(index.query(view)).toEqual(['a1', 'n'])
})

const note = (id: string, x: number) => ({
  id, kind: 'note' as const, text: '', box: { x, y: 0, width: 100, height: 80 },
})

test('snaps in CSS pixels at multiple zooms and respects shape and paint order', () => {
  const ellipse = { id: 'e', kind: 'shape' as const, shape: 'ellipse' as const, box: note('e', 200).box }
  const document: CanvasDocument = { ...createEmptyCanvas(), order: ['n', 'top', 'e'],
    entities: { n: note('n', 0), top: note('top', 0), e: ellipse } }
  const index = createSpatialIndex(document)
  const view = { width: 700, height: 420 }
  for (const zoom of [0.5, 2]) {
    const camera = { center: { x: 10, y: 20 }, zoom }
    const pick = (x: number, y: number, excludedId?: string) =>
      pickConnectorAnchor(document, index, worldToScreen({ x, y }, camera, view), camera, view, excludedId)
    expect(pick(100 - 2, 40)).toEqual({ itemId: 'top', side: 'east' })
    expect(pick(100 + 11 / zoom, 40, 'top')).toEqual({ itemId: 'n', side: 'east' })
    expect(pick(100 + 13 / zoom, 40)).toBeNull()
    expect(pick(250, -11 / zoom)).toEqual({ itemId: 'e', side: 'north' })
    expect(pick(185, -15)).toBeNull()
  }
})

test('reconnects without changing paint order and tracks only the new endpoint', () => {
  const link: ConnectorEntity = { id: 'arrow', kind: 'connector',
    start: { itemId: 'left', side: 'east' }, end: { itemId: 'old', side: 'west' } }
  const document: CanvasDocument = { ...createEmptyCanvas(), order: ['arrow', 'left', 'old', 'new'],
    entities: { arrow: link, left: note('left', 0), old: note('old', 200), new: note('new', 400) } }
  const initial = createSceneHistory(document)
  const command = { type: 'set-connector-anchor' as const, id: 'arrow', endpoint: 'end' as const }
  expect(commitScene(initial, { ...command, anchor: link.end })).toBe(initial)
  expect(commitScene(initial, { ...command, anchor: link.start })).toBe(initial)
  const attached = commitScene(initial, { ...command, anchor: { itemId: 'new', side: 'west' } })
  expect(attached.document.order).toBe(document.order)
  expect(undoScene(attached).document).toEqual(document)
  expect(redoScene(undoScene(attached)).document).toEqual(attached.document)
  const index = createSpatialIndex(document)
  index.update(attached.document, ['arrow'])
  expect(index.affected(['old'])).toEqual(new Set(['old']))
  expect(index.affected(['new'])).toEqual(new Set(['new', 'arrow']))
  const moved = commitScene(attached, { type: 'set-box', id: 'new', box: { ...note('new', 400).box, y: 200 } })
  index.update(moved.document, ['new'])
  expect(index.query({ x: 397, y: 222, width: 5, height: 10 })).toContain('arrow')
})

test('picks connector anchor on text entity', () => {
  const doc: CanvasDocument = {
    format: 'cnv',
    version: 2,
    order: ['t1'],
    entities: {
      t1: { id: 't1', kind: 'text', box: { x: 100, y: 100, width: 120, height: 36 }, text: 'Combate', color: '#352e2a', font: 'hand', size: 'l', fontSize: 30, align: 'left', opacity: 100, wrap: false },
    },
  }
  const index = createSpatialIndex(doc)
  const anchor = pickConnectorAnchor(doc, index, { x: 220, y: 118 }, { center: { x: 400, y: 300 }, zoom: 1 }, { width: 800, height: 600 })
  expect(anchor).toEqual({ itemId: 't1', side: 'east' })
})
