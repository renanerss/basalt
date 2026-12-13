import { expect, test } from 'vitest'
import { createKanbanContent, indexCardColumns, validateKanbanContent, type KanbanContent } from '../../src/domain/kanban/content'

const board: KanbanContent = {
  columnIds: ['a', 'b'],
  columns: { a: { id: 'a', title: 'A fazer', cardIds: ['c'] }, b: { id: 'b', title: 'Feito', cardIds: [] } },
  cards: { c: { id: 'c', title: 'Revisão 🧪', description: 'linha 1\nlinha 2' } },
}

test('round-trips ordered columns, Unicode and multiline cards', () => {
  expect(validateKanbanContent(JSON.parse(JSON.stringify(board)))).toEqual(board)
  expect(indexCardColumns(board).get('c')).toBe('a')
  let id = 0
  const blank = createKanbanContent(() => String(++id))
  expect(blank.columnIds.map((column) => blank.columns[column].title)).toEqual(['A fazer', 'Em andamento', 'Concluído'])
})

test('rejects corrupt, incompatible and inconsistent documents', () => {
  for (const invalid of [
    { ...board, columns: { ...board.columns, b: { ...board.columns.b, cardIds: ['c'] } } },
    { ...board, columns: { ...board.columns, a: { ...board.columns.a, cardIds: [] } } },
    { ...board, columns: { ...board.columns, a: { ...board.columns.a, cardIds: ['missing'] } } },
    { ...board, cards: { c: { ...board.cards.c, id: 'different' } } },
    { ...board, cards: { c: { ...board.cards.c, title: '  ' } } },
    { ...board, columnIds: ['a'] },
  ]) expect(validateKanbanContent(invalid)).toBeNull()
})
