import { StampIcon } from './theme/StampIcon'
import { createPortal } from 'react-dom'
import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KanbanContent, Card, Column } from '../domain/kanban/content'
import type { KanbanViewport } from './kanban/layout'
import { useCardDrag } from './kanban/drop'
import type { DropTarget } from './kanban/drop'

export type BoardActions = {
  addCard(columnId: string): void
  editCard(card: Card, columnId: string): void
  addColumn(): void
  dropCard(cardId: string, target: DropTarget): void
  renameColumn(column: Column): void
  deleteColumn(column: Column): void
  moveColumn(id: string, index: number): void
}

const CardTile = memo(function CardTile({ card, columnId, selected, onOpen }: {
  card: Card
  columnId: string
  selected: boolean
  onOpen: BoardActions['editCard']
}) {
  return (
    <li className={'card' + (selected ? ' selected' : '')} data-card-id={card.id}>
      <span className="drag-handle" data-drag-handle aria-hidden="true"><StampIcon name="grip" size={16} /></span>
      <button type="button" className="card-content" aria-label={card.title} onClick={() => onOpen(card, columnId)}>
        <span className="card-title">{card.title}</span>
        {card.description && <span className="card-preview">{card.description}</span>}
      </button>
    </li>
  )
})

function ColumnView({ column, index, count, board, selected, actions }: {
  column: Column
  index: number
  count: number
  board: KanbanContent
  selected?: string
  actions: BoardActions
}) {
  const headingId = useId()
  const [menu, setMenu] = useState(false)
  function run(action: () => void) {
    setMenu(false)
    action()
  }
  return (
    <section className="column" data-column-id={column.id} aria-labelledby={headingId}>
      <header className="column-header">
        <span className="column-dot" data-color={index % 4} aria-hidden="true" />
        <h2 id={headingId}>{column.title}</h2>
        <span className="card-count" aria-label={column.cardIds.length + ' cartões'}>{column.cardIds.length}</span>
        <div className="column-options" onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false)
        }}>
          <button type="button" className="icon-button" aria-label="Opções da coluna" aria-expanded={menu}
            onClick={() => setMenu(!menu)}><StampIcon name="more" /></button>
          {menu && <div className="column-menu">
            <button onClick={() => run(() => actions.renameColumn(column))}>Renomear coluna</button>
            <button disabled={index === 0} onClick={() => run(() => actions.moveColumn(column.id, index - 1))}>Mover para a esquerda</button>
            <button disabled={index === count - 1} onClick={() => run(() => actions.moveColumn(column.id, index + 1))}>Mover para a direita</button>
            <button className="danger-text" onClick={() => run(() => actions.deleteColumn(column))}>Excluir coluna</button>
          </div>}
        </div>
      </header>
      <button className="new-card" onClick={() => actions.addCard(column.id)}><StampIcon name="plus" size={14} /> Novo cartão</button>
      <div className="column-scroll" data-column-scroll>
        <ul className="card-list">
          {column.cardIds.map((id) => <CardTile key={id} card={board.cards[id]} columnId={column.id}
            selected={selected === id} onOpen={actions.editCard} />)}
        </ul>
      </div>
    </section>
  )
}

export function BoardView({ board, selected, zoom, actions, viewport, onViewport }: {
  board: KanbanContent; selected?: string; zoom: number; actions: BoardActions
  viewport: KanbanViewport; onViewport(viewport: KanbanViewport): void
}) {
  const root = useRef<HTMLDivElement>(null)
  const saved = useRef(viewport)
  const pendingDrop = useRef<{ cardId: string; rects: Map<string, { left: number; top: number }> } | null>(null)
  const dropAnimations = useRef<Animation[]>([])

  function cancelDropAnimations() {
    for (const animation of dropAnimations.current) animation.cancel()
    dropAnimations.current = []
  }

  useEffect(() => cancelDropAnimations, [])

  useLayoutEffect(() => {
    const board = root.current!
    board.scrollLeft = saved.current.scrollX
    for (const column of board.querySelectorAll<HTMLElement>('[data-column-scroll]')) {
      const id = column.parentElement?.dataset.columnId
      column.scrollTop = id ? saved.current.scrollYByColumn.get(id) ?? 0 : 0
    }
  }, [])

  useLayoutEffect(() => {
    const pending = pendingDrop.current
    if (!pending || !root.current) return
    pendingDrop.current = null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const scale = zoom || 1
    const running: Animation[] = []
    for (const node of root.current.querySelectorAll<HTMLElement>('[data-card-id]')) {
      const before = pending.rects.get(node.dataset.cardId!)
      if (!before) continue
      const after = node.getBoundingClientRect()
      const dx = (before.left - after.left) / scale
      const dy = (before.top - after.top) / scale
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue
      const animation = node.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)`, opacity: node.dataset.cardId === pending.cardId ? 0.85 : 1 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 },
        ],
        { duration: 150, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      )
      animation.onfinish = () => {
        dropAnimations.current = dropAnimations.current.filter((item) => item !== animation)
      }
      running.push(animation)
    }
    dropAnimations.current = running
  }, [board, zoom])

  function handleDrop(cardId: string, target: DropTarget) {
    cancelDropAnimations()
    if (root.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const rects = new Map<string, { left: number; top: number }>()
      for (const node of root.current.querySelectorAll<HTMLElement>('[data-card-id]')) {
        const { left, top } = node.getBoundingClientRect()
        rects.set(node.dataset.cardId!, { left, top })
      }
      pendingDrop.current = { cardId, rects }
    }
    actions.dropCard(cardId, target)
  }

  const { marker, ghost, handlers } = useCardDrag(handleDrop, cancelDropAnimations)
  return (
    <div ref={root} className="board-scroll" aria-label="Colunas" {...handlers} onScrollCapture={event => {
      const board = event.currentTarget
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      const id = target.matches('[data-column-scroll]') ? target.parentElement?.dataset.columnId : undefined
      const prior = saved.current
      if (board.scrollLeft === prior.scrollX && (!id || target.scrollTop === (prior.scrollYByColumn.get(id) ?? 0))) return
      const columns = new Map(prior.scrollYByColumn)
      if (id) columns.set(id, target.scrollTop)
      saved.current = { scrollX: board.scrollLeft, scrollYByColumn: columns }
      onViewport(saved.current)
    }}>
      {board.columnIds.map((id, index) => (
        <ColumnView key={id} column={board.columns[id]} index={index}
          count={board.columnIds.length} board={board} selected={selected} actions={actions} />
      ))}
      <button className="add-column" onClick={actions.addColumn}><StampIcon name="plus" size={14} /> Nova coluna</button>
      {createPortal(<>
        <div className="drop-marker" ref={marker} aria-hidden="true" hidden />
        <div className="drag-ghost" ref={ghost} aria-hidden="true" hidden />
      </>, document.body)}
    </div>
  )
}
