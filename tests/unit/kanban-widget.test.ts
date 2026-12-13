import { expect, test } from 'vitest'
import { createEmptyCanvas, type KanbanEntity } from '../../src/domain/canvas'
import { createKanbanContent } from '../../src/domain/kanban/content'
import { commitScene, createSceneHistory, undoScene } from '../../src/domain/canvas-history'

export function sampleWidget(id: string, x: number): KanbanEntity {
  let counter = 0
  const content = createKanbanContent(() => String(++counter))
  content.cards.shared = { id: 'shared', title: 'Cartão ' + id, description: id }
  content.columns['1'].cardIds = ['shared']
  return { kind: 'kanban', id, title: 'Quadro ' + id, box: { x, y: 0, width: 720, height: 440 }, content }
}

test('moves and edits two widgets with repeated local IDs in the document history', () => {
  const k1 = sampleWidget('k1', 0)
  const k2 = sampleWidget('k2', 800)
  const before = createSceneHistory({ ...createEmptyCanvas(), order: ['k1', 'k2'], entities: { k1, k2 } })
  const edited = commitScene(before, { type: 'edit-kanban', id: 'k2',
    command: { type: 'editCard', id: 'shared', title: 'Revisão', description: 'Ação 🧪' } })
  const after = commitScene(edited, { type: 'set-box', id: 'k1', box: { ...k1.box, x: 40 } })
  expect(after.document.entities.k1).toMatchObject({ content: k1.content, box: { x: 40 } })
  expect(after.document.entities.k2).toMatchObject({ box: k2.box, content: { cards: { shared: { title: 'Revisão' } } } })
  expect(undoScene(after).document).toEqual(edited.document)
  expect(undoScene(undoScene(after)).document).toEqual(before.document)
})
