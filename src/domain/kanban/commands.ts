import { indexCardColumns, type Card, type Column, type KanbanContent } from './content'

export type KanbanCommand =
  | { type: 'addColumn'; id: string; title: string }
  | { type: 'renameColumn'; id: string; title: string }
  | { type: 'moveColumn'; id: string; index: number }
  | { type: 'deleteColumn'; id: string }
  | { type: 'addCard'; columnId: string; card: Card }
  | { type: 'editCard'; id: string; title: string; description: string }
  | { type: 'moveCard'; id: string; columnId: string; index: number }
  | { type: 'deleteCard'; id: string }

type Transaction = {
  columnIds?: string[]
  columns: Record<string, Column | null>
  cards: Record<string, Card | null>
}
function own<T>(record: Record<string, T>, id: string): T | undefined {
  return Object.hasOwn(record, id) ? record[id] : undefined
}

function insert(ids: string[], id: string, index: number): string[] | undefined {
  if (!Number.isInteger(index) || index < 0 || index > ids.length) return undefined
  return [...ids.slice(0, index), id, ...ids.slice(index)]
}

function plan(board: KanbanContent, command: KanbanCommand): Transaction | undefined {
  const tx: Transaction = { columns: Object.create(null), cards: Object.create(null) }

  switch (command.type) {
    case 'addColumn': {
      const title = command.title.trim()
      if (!title || !command.id || own(board.columns, command.id)) return
      tx.columnIds = [...board.columnIds, command.id]
      tx.columns[command.id] = { id: command.id, title, cardIds: [] }
      break
    }
    case 'renameColumn': {
      const column = own(board.columns, command.id)
      const title = command.title.trim()
      if (!column || !title || title === column.title) return
      tx.columns[column.id] = { ...column, title }
      break
    }
    case 'moveColumn': {
      const original = board.columnIds.indexOf(command.id)
      if (original < 0 || original === command.index) return
      const after = insert(board.columnIds.filter((id) => id !== command.id), command.id, command.index)
      if (!after) return
      tx.columnIds = after
      break
    }
    case 'deleteColumn': {
      const column = own(board.columns, command.id)
      if (!column) return
      tx.columnIds = board.columnIds.filter((id) => id !== column.id)
      tx.columns[column.id] = null
      for (const id of column.cardIds) tx.cards[id] = null
      break
    }
    case 'addCard': {
      const column = own(board.columns, command.columnId)
      const { card } = command
      const title = card.title.trim()
      if (!column || !title || !card.id || own(board.cards, card.id)) return
      tx.cards[card.id] = { ...card, title }
      tx.columns[column.id] = { ...column, cardIds: [...column.cardIds, card.id] }
      break
    }
    case 'editCard': {
      const card = own(board.cards, command.id)
      const title = command.title.trim()
      if (!card || !title || (title === card.title && command.description === card.description)) return
      tx.cards[card.id] = { ...card, title, description: command.description }
      break
    }
    case 'moveCard':
    case 'deleteCard': {
      const card = own(board.cards, command.id)
      if (!card) return
      const originId = indexCardColumns(board).get(card.id)
      if (originId === undefined) return
      const origin = board.columns[originId]
      const withoutCard = origin.cardIds.filter((id) => id !== card.id)
      tx.columns[origin.id] = { ...origin, cardIds: withoutCard }

      if (command.type === 'deleteCard') {
        tx.cards[card.id] = null
        break
      }
      const destination = own(board.columns, command.columnId)
      if (!destination) return
      const stays = destination.id === origin.id
      if (stays && origin.cardIds.indexOf(card.id) === command.index) return
      const order = insert(stays ? withoutCard : destination.cardIds, card.id, command.index)
      if (!order) return
      tx.columns[destination.id] = { ...destination, cardIds: order }
      break
    }
  }
  return tx
}

function applyRecord<T>(original: Record<string, T>, changes: Record<string, T | null>) {
  const entries = Object.entries(changes)
  if (!entries.length) return original
  const next: Record<string, T> = Object.assign(Object.create(null), original)
  for (const [id, value] of entries) {
    if (value === null) delete next[id]
    else next[id] = value
  }
  return next
}

function apply(board: KanbanContent, tx: Transaction): KanbanContent {
  return {
    ...board,
    columnIds: tx.columnIds ?? board.columnIds,
    columns: applyRecord(board.columns, tx.columns),
    cards: applyRecord(board.cards, tx.cards),
  }
}

export function applyKanbanCommand(content: KanbanContent, command: KanbanCommand): KanbanContent {
  const transaction = plan(content, command)
  return transaction ? apply(content, transaction) : content
}
