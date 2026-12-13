export type Card = { id: string; title: string; description: string }
export type Column = { id: string; title: string; cardIds: string[] }
export type KanbanContent = {
  columnIds: string[]
  columns: Record<string, Column>
  cards: Record<string, Card>
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function ids(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && id.length > 0)
}

function hasTitle(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

export function validateKanbanContent(parsed: unknown): KanbanContent | null {
  if (!record(parsed) || !ids(parsed.columnIds) || !record(parsed.columns) || !record(parsed.cards)) return null
  const columns: Record<string, Column> = Object.create(null)
  const cards: Record<string, Card> = Object.create(null)

  for (const [id, value] of Object.entries(parsed.cards)) {
    if (!record(value) || value.id !== id || !id || !hasTitle(value.title) || typeof value.description !== 'string') {
      return null
    }
    cards[id] = { id, title: value.title, description: value.description }
  }

  if (new Set(parsed.columnIds).size !== Object.keys(parsed.columns).length ||
      new Set(parsed.columnIds).size !== parsed.columnIds.length) return null
  const seenCards = new Set<string>()
  for (const id of parsed.columnIds) {
    if (!Object.hasOwn(parsed.columns, id)) return null
    const value = parsed.columns[id]
    if (!record(value) || value.id !== id || !hasTitle(value.title) || !ids(value.cardIds)) return null
    for (const cardId of value.cardIds) {
      if (seenCards.has(cardId) || !Object.hasOwn(cards, cardId)) return null
      seenCards.add(cardId)
    }
    columns[id] = { id, title: value.title, cardIds: value.cardIds }
  }
  if (seenCards.size !== Object.keys(cards).length) return null

  return { columnIds: parsed.columnIds, columns, cards }
}

export function createKanbanContent(newId: () => string): KanbanContent {
  const columns = ['A fazer', 'Em andamento', 'Concluído'].map((title) => ({
    id: newId(), title, cardIds: [],
  }))
  return {
    columnIds: columns.map(({ id }) => id),
    columns: Object.fromEntries(columns.map((column) => [column.id, column])),
    cards: {},
  }
}

export function indexCardColumns(board: KanbanContent): ReadonlyMap<string, string> {
  const index = new Map<string, string>()
  for (const columnId of board.columnIds) {
    for (const cardId of board.columns[columnId].cardIds) index.set(cardId, columnId)
  }
  return index
}
