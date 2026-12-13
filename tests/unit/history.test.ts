import { expect, test } from 'vitest'
import { createKanbanContent } from '../../src/domain/kanban/content'
import type { KanbanCommand } from '../../src/domain/kanban/commands'
import { createEmptyCanvas, type KanbanEntity } from '../../src/domain/canvas'
import { commitScene, createSceneHistory, redoScene as redo, undoScene as undo, type SceneHistory } from '../../src/domain/canvas-history'

function commit(state: SceneHistory, command: KanbanCommand) {
  return commitScene(state, { type: 'edit-kanban', id: 'k', command })
}

function content(state: SceneHistory) {
  return (state.document.entities.k as KanbanEntity).content
}

function setup() {
  let id = 0
  const widget: KanbanEntity = { id: 'k', kind: 'kanban', title: 'Kanban',
    box: { x: 0, y: 0, width: 720, height: 440 }, content: createKanbanContent(() => String(++id)) }
  return commit(createSceneHistory({ ...createEmptyCanvas(), order: ['k'], entities: { k: widget } }), {
    type: 'addCard', columnId: '1', card: { id: 'c', title: 'Ação', description: '' },
  })
}

test('moves a card across columns and reverses column deletion atomically', () => {
  const initial = setup()
  const moved = commit(initial, { type: 'moveCard', id: 'c', columnId: '2', index: 0 })
  expect(content(moved).columns['1'].cardIds).toEqual([])
  expect(content(moved).columns['2'].cardIds).toEqual(['c'])
  expect(moved.undo).toHaveLength(initial.undo.length + 1)
  expect(content(undo(moved))).toEqual(content(initial))
  expect(content(redo(undo(moved)))).toEqual(content(moved))
  const deleted = commit(initial, { type: 'deleteColumn', id: '1' })
  expect(content(deleted).cards.c).toBeUndefined()
  expect(content(undo(deleted))).toEqual(content(initial))
})

test('uses post-removal indices and preserves redo for no-ops', () => {
  let state = setup()
  state = commit(state, { type: 'addCard', columnId: '1', card: { id: 'd', title: 'Segunda', description: '' } })
  state = commit(state, { type: 'moveCard', id: 'c', columnId: '1', index: 1 })
  expect(content(state).columns['1'].cardIds).toEqual(['d', 'c'])
  state = commit(state, { type: 'moveCard', id: 'c', columnId: '1', index: 0 })
  expect(content(state).columns['1'].cardIds).toEqual(['c', 'd'])
  const previous = undo(state)
  expect(commit(previous, { type: 'moveCard', id: 'c', columnId: '1', index: 1 })).toBe(previous)
  expect(commit(previous, { type: 'editCard', id: 'c', title: 'Outro', description: 'descrição' }).redo).toEqual([])
})

test('maintains ordered columns, drops old history and deletes cards', () => {
  let state = commit(setup(), { type: 'addColumn', id: 'extra', title: 'Próxima' })
  state = commit(state, { type: 'moveColumn', id: 'extra', index: 0 })
  expect(content(state).columnIds).toEqual(['extra', '1', '2', '3'])
  for (let i = 0; i < 201; i++) state = commit(state, { type: 'renameColumn', id: 'extra', title: String(i) })
  expect(state.undo).toHaveLength(200)
  state = commit(state, { type: 'deleteCard', id: 'c' })
  expect(content(state).columns['1'].cardIds).toEqual([])
  expect(content(state).cards.c).toBeUndefined()
})
