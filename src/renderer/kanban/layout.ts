import type { Box, KanbanEntity } from '../../domain/canvas'

export const KANBAN_WIDTH = 720
export const KANBAN_HEIGHT = 440
export const KANBAN_EDIT_ZOOM = 0.5
export const KANBAN_DETAIL_ZOOM = 0.35
export const KANBAN_HEADER_HEIGHT = 48
export const KANBAN_MIN_COLUMN_WIDTH = 200

export const kanbanMetrics = {
  gutter: 12, gap: 8, scrollbar: 10, columnHeader: 36, actions: 32,
  cardPadding: 6, cardHeight: 62, cardGap: 6, addColumn: 124,
} as const

export type KanbanViewport = { scrollX: number; scrollYByColumn: ReadonlyMap<string, number> }
export type KanbanColumnLayout = {
  id: string; box: Box; header: Box; clip: Box; cards: readonly { id: string; box: Box }[]
}
export type KanbanLayout = { header: Box; clip: Box; columns: readonly KanbanColumnLayout[] }
export const initialKanbanViewport: KanbanViewport = { scrollX: 0, scrollYByColumn: new Map() }

export function kanbanColumnWidth(width: number, count: number): number {
  const slots = Math.max(3, count)
  return Math.max(KANBAN_MIN_COLUMN_WIDTH, (width - 2 * kanbanMetrics.gutter - (slots - 1) * kanbanMetrics.gap) / slots)
}

function intersect(a: Box, b: Box): Box {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  return { x, y, width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y) }
}

export function layoutKanban(entity: KanbanEntity, viewport: KanbanViewport): KanbanLayout {
  const m = kanbanMetrics
  const { width, height } = entity.box
  const ids = entity.content.columnIds
  const columnWidth = kanbanColumnWidth(width, ids.length)
  const header = { x: 0, y: 0, width, height: KANBAN_HEADER_HEIGHT }
  const clip = { x: m.gutter, y: header.height, width: Math.max(0, width - 2 * m.gutter),
    height: Math.max(0, height - header.height - m.gutter - m.scrollbar) }
  const step = columnWidth + m.gap
  const scrollX = Math.max(0, Math.min(viewport.scrollX, ids.length * step + m.addColumn - clip.width))
  const first = Math.floor(scrollX / step)
  const end = Math.ceil((scrollX + clip.width) / step)
  const columns: KanbanColumnLayout[] = []
  for (let index = first; index < Math.min(end, ids.length); index++) {
    const id = ids[index]
    const column = entity.content.columns[id]
    const box = { x: clip.x + index * step - scrollX, y: clip.y, width: columnWidth, height: clip.height }
    if (!intersect(clip, box).width || !box.height) continue
    const cardViewport = { x: box.x + 1, y: box.y + 1 + m.columnHeader + m.actions,
      width: box.width - 2 - m.scrollbar, height: Math.max(0, box.height - 2 - m.columnHeader - m.actions) }
    const stride = m.cardHeight + m.cardGap
    const contentHeight = 2 * m.cardPadding + Math.max(0, column.cardIds.length * stride - m.cardGap)
    const scrollY = Math.max(0, Math.min(viewport.scrollYByColumn.get(id) ?? 0, contentHeight - cardViewport.height))
    const firstCard = Math.max(0, Math.floor((scrollY - m.cardPadding + m.cardGap) / stride))
    const lastCard = Math.min(column.cardIds.length, Math.ceil((scrollY + cardViewport.height - m.cardPadding) / stride))
    const cards = column.cardIds.slice(firstCard, lastCard).map((cardId, localIndex) => ({
      id: cardId, box: { x: cardViewport.x + m.cardPadding,
        y: cardViewport.y + m.cardPadding + (firstCard + localIndex) * stride - scrollY,
        width: Math.max(0, cardViewport.width - 2 * m.cardPadding), height: m.cardHeight },
    }))
    columns.push({ id, box, header: { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: m.columnHeader },
      clip: intersect(clip, cardViewport), cards })
  }
  return { header, clip, columns }
}
