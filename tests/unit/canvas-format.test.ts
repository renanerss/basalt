import { expect, test } from 'vitest'
import { createEmptyCanvas, decodeCanvas, encodeCanvas, type CanvasDocument } from '../../src/domain/canvas'

const box = { x: 10, y: -20, width: 100, height: 80 }
function kanban(id: string, description: string) {
  return {
    kind: 'kanban' as const, id, box, title: id,
    content: {
      columnIds: ['todo'],
      columns: { todo: { id: 'todo', title: 'A fazer', cardIds: ['cartão-1'] } },
      cards: { 'cartão-1': { id: 'cartão-1', title: 'Revisão', description } },
    },
  }
}

const mixed: CanvasDocument = {
  ...{ format: 'cnv' as const, version: 1 as const },
  order: ['n1', 's1', 'a1', 'k1', 'k2'],
  entities: {
    n1: { kind: 'note', id: 'n1', box, text: 'Ação 🧪\nlinha 2' },
    s1: { kind: 'shape', id: 's1', box, shape: 'ellipse' },
    a1: { kind: 'connector', id: 'a1', start: { itemId: 'n1', side: 'east' }, end: { itemId: 's1', side: 'west' } },
    k1: kanban('k1', 'Primeira descrição'),
    k2: kanban('k2', 'Segunda descrição'),
  },
}

test('creates a blank document and round-trips a mixed canvas', () => {
  expect(createEmptyCanvas()).toEqual({ format: 'cnv', version: 1, order: [], entities: {} })
  expect(decodeCanvas(encodeCanvas(mixed))).toEqual({ ok: true, document: mixed })
  expect(encodeCanvas(mixed).endsWith('\n')).toBe(true)
})

test('rejects malformed, incompatible and inconsistent documents', () => {
  expect(decodeCanvas('{')).toEqual({ ok: false, code: 'invalid-json' })
  expect(decodeCanvas(JSON.stringify({ ...mixed, version: 99 }))).toEqual({ ok: false, code: 'unsupported-version' })
  const a1 = mixed.entities.a1
  for (const invalid of [
    { ...mixed, format: 'kbn' },
    { ...mixed, order: ['n1', 'n1', ...mixed.order.slice(2)] },
    { ...mixed, entities: { ...mixed.entities, a1: { ...a1, end: { itemId: 'toString', side: 'west' } } } },
    { ...mixed, entities: { ...mixed.entities, s1: { ...mixed.entities.s1, box: { ...box, width: 0 } } } },
    ...['untitled', 'orphan'].map((failure) => {
      const k1 = kanban('k1', '')
      if (failure === 'untitled') k1.content.cards['cartão-1'].title = ' '
      else k1.content.columns.todo.cardIds = []
      return { ...mixed, entities: { ...mixed.entities, k1 } }
    }),
  ]) expect(decodeCanvas(JSON.stringify(invalid))).toEqual({ ok: false, code: 'invalid-canvas' })
})

test('rejects invalid frame hierarchy and new entities disguised as v1', () => {
  const root = { id: 'root', kind: 'frame', box, title: 'Principal' } as const
  const child = { ...root, id: 'child', parentId: 'root' }
  const scene = { format: 'cnv', version: 2, order: ['root', 'child'], entities: { root, child } }
  expect(decodeCanvas(JSON.stringify(scene))).toMatchObject({ ok: true })
  for (const invalid of [
    { ...scene, version: 1 },
    { ...scene, entities: { root: { ...root, parentId: 'child' }, child } },
    { ...scene, entities: { root, child: { ...child, parentId: 'missing' } } },
  ]) expect(decodeCanvas(JSON.stringify(invalid))).toEqual({ ok: false, code: 'invalid-canvas' })
})

test('rejects duplicate entity members before they can overwrite one another', () => {
  const note = JSON.stringify(mixed.entities.n1)
  const duplicate = `{"format":"cnv","version":1,"order":["n1"],"entities":{"n1":${note},"\\u006e1":${note}}}`
  expect(decodeCanvas(duplicate)).toEqual({ ok: false, code: 'invalid-canvas' })
})

test('decodes v2 text entities and connectors anchored to text', () => {
  const doc = {
    format: 'cnv',
    version: 2,
    order: ['t1', 't2', 'c1'],
    entities: {
      t1: { id: 't1', kind: 'text', box: { x: 10, y: 20, width: 120, height: 32 }, text: 'Combate', color: '#e6e0ce', font: 'hand', size: 'l', fontSize: 30, align: 'left', opacity: 100, wrap: false },
      t2: { id: 't2', kind: 'text', box: { x: 240, y: 20, width: 140, height: 28 }, text: 'Combo base', color: '#e6e0ce', font: 'hand', size: 'm', fontSize: 22, align: 'left', opacity: 100, wrap: false },
      c1: { id: 'c1', kind: 'connector', start: { itemId: 't1', side: 'east' }, end: { itemId: 't2', side: 'west' } },
    },
  }
  expect(decodeCanvas(JSON.stringify(doc))).toMatchObject({ ok: true })
})

test('rejects invalid text opacity or fontSize', () => {
  const bad = {
    format: 'cnv',
    version: 2,
    order: ['t1'],
    entities: {
      t1: { id: 't1', kind: 'text', box: { x: 0, y: 0, width: 50, height: 20 }, text: 'x', color: '#e6e0ce', font: 'hand', size: 'm', fontSize: 0, align: 'left', opacity: 150, wrap: false },
    },
  }
  expect(decodeCanvas(JSON.stringify(bad))).toEqual({ ok: false, code: 'invalid-canvas' })
})

test('decodes v2 note/shape semantic colors and shape text, while rejecting them in v1', () => {
  const v2 = {
    format: 'cnv',
    version: 2,
    order: ['n1', 's1'],
    entities: {
      n1: { id: 'n1', kind: 'note', box, text: 'Ideia', color: 'coral' },
      s1: { id: 's1', kind: 'shape', box, shape: 'rectangle', color: 'lavender', text: 'Etapa 1' },
    },
  }
  expect(decodeCanvas(JSON.stringify(v2))).toMatchObject({ ok: true })
  expect(decodeCanvas(JSON.stringify({ ...v2, version: 1 }))).toEqual({ ok: false, code: 'invalid-canvas' })
  expect(decodeCanvas(JSON.stringify({
    ...v2,
    entities: { ...v2.entities, n1: { ...v2.entities.n1, color: 'neon-pink' } },
  }))).toEqual({ ok: false, code: 'invalid-canvas' })
})
