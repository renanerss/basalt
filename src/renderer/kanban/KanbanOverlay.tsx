import { StampIcon } from '../theme/StampIcon'
import { useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import type { Box, KanbanEntity } from '../../domain/canvas'
import type { KanbanCommand } from '../../domain/kanban/commands'
import type { Card, Column } from '../../domain/kanban/content'
import { BoardDialogs, type BoardDialog } from '../BoardDialogs'
import { BoardView, type BoardActions } from '../BoardView'
import { CardEditor, type CardDraft } from '../CardEditor'
import { KANBAN_HEADER_HEIGHT, kanbanColumnWidth, kanbanMetrics, type KanbanViewport } from './layout'

export type KanbanControls = { finish(): boolean; hasDraft(): boolean }

export function KanbanOverlay({ entity, box, zoom, closing = false, control, viewport, onViewport, onCommand, onRename, onClose }: {
  entity: KanbanEntity
  box: Box
  zoom: number
  closing?: boolean
  control: Ref<KanbanControls>
  viewport: KanbanViewport
  onViewport(viewport: KanbanViewport): void
  onCommand(command: KanbanCommand): void
  onRename(title: string): void
  onClose(): void
}) {
  const [title, setTitle] = useState<string | null>(null)
  const [invalidTitle, setInvalidTitle] = useState(false)
  const [draft, setDraft] = useState<CardDraft | null>(null)
  const [dialog, setDialog] = useState<BoardDialog | null>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const sectionRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    if (sectionRef.current) sectionRef.current.inert = closing
  }, [closing])
  const content = entity.content
  const metrics = kanbanMetrics
  const appearance = {
    '--column-width': kanbanColumnWidth(entity.box.width, content.columnIds.length) + 'px',
    '--kgutter': metrics.gutter + 'px', '--kgap': metrics.gap + 'px', '--kscrollbar': metrics.scrollbar + 'px',
    '--kcolumn-head': metrics.columnHeader + 'px', '--kactions': metrics.actions + 'px',
    '--kcard-padding': metrics.cardPadding + 'px', '--kcard-gap': metrics.cardGap + 'px',
    '--kcard-height': metrics.cardHeight + 'px', '--kadd-column': metrics.addColumn + 'px',
  } as CSSProperties

  function confirmTitle() {
    if (title === null) return true
    if (!title.trim()) {
      setInvalidTitle(true)
      titleInput.current?.focus({ preventScroll: true })
      return false
    }
    onRename(title)
    setTitle(null)
    setInvalidTitle(false)
    return true
  }

  function confirmCard() {
    if (!draft) return true
    if (!draft.card.title.trim()) {
      setDraft({ ...draft, invalid: true })
      document.getElementById('card-title')?.focus({ preventScroll: true })
      return false
    }
    if (draft.isNew) onCommand({ type: 'addCard', columnId: draft.columnId, card: draft.card })
    else onCommand({ type: 'editCard', ...draft.card })
    setDraft(null)
    return true
  }

  useImperativeHandle(control, () => ({
    hasDraft: () => title !== null || draft !== null || dialog !== null,
    finish() {
      if (dialog) return false
      if (title !== null && !title.trim()) return confirmTitle()
      if (draft && !draft.card.title.trim()) return confirmCard()
      return confirmTitle() && confirmCard()
    },
  }))

  const actions: BoardActions = {
    addCard(columnId) {
      if (!confirmCard()) return
      setDraft({ columnId, card: { id: crypto.randomUUID(), title: '', description: '' }, isNew: true, invalid: false })
    },
    editCard(card: Card, columnId) {
      if (draft?.card.id === card.id || !confirmCard()) return
      setDraft({ card, columnId, isNew: false, invalid: false })
    },
    addColumn() { if (confirmCard()) setDialog({ type: 'column-name' }) },
    renameColumn(column: Column) { if (confirmCard()) setDialog({ type: 'column-name', column }) },
    deleteColumn(column: Column) {
      const newCard = draft?.isNew && draft.columnId === column.id ? draft.card.id : undefined
      if (!confirmCard()) return
      const current = newCard ? { ...column, cardIds: [...column.cardIds, newCard] } : column
      if (current.cardIds.length) setDialog({ type: 'drop-column', column: current })
      else onCommand({ type: 'deleteColumn', id: column.id })
    },
    moveColumn(id, index) { onCommand({ type: 'moveColumn', id, index }) },
    dropCard(id, target) {
      onCommand({ type: 'moveCard', id, ...target })
      setDraft((current) => current?.card.id === id ? { ...current, columnId: target.columnId } : current)
    },
  }

  return <>
    <section ref={sectionRef} className="kanban-overlay" data-testid="kanban-overlay" data-entity-id={entity.id}
      data-closing={closing ? '' : undefined} aria-label={entity.title}
      style={{ ...appearance, left: box.x, top: box.y, width: entity.box.width, height: entity.box.height, transform: 'scale(' + zoom + ')' }}>
      <header className="kanban-header" data-kanban-handle data-testid="kanban-handle" style={{ height: KANBAN_HEADER_HEIGHT }}>
        {title === null ? <>
          <h2>{entity.title}</h2>
          <button type="button" className="kanban-icon" aria-label="Editar título do Kanban" onClick={() => setTitle(entity.title)}><StampIcon name="pen" size={16} /></button>
        </> : <form className="kanban-title" onSubmit={(event) => { event.preventDefault(); confirmTitle() }}>
          <input aria-label="Título do Kanban" ref={titleInput} autoFocus value={title}
            aria-invalid={invalidTitle || undefined} onChange={(event) => { setTitle(event.target.value); setInvalidTitle(false) }}
            onBlur={(event) => { if (event.relatedTarget || document.hasFocus()) confirmTitle() }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return
              event.stopPropagation()
              setInvalidTitle(false)
              setTitle(null)
            }} />
          {invalidTitle && <span role="alert">Informe um título.</span>}
        </form>}
        <button type="button" className="kanban-icon kanban-close" aria-label="Fechar edição do Kanban" onClick={onClose}><StampIcon name="close" /></button>
      </header>
      <div className="kanban-columns">
        <BoardView board={content} selected={draft?.card.id} zoom={zoom} actions={actions} viewport={viewport} onViewport={onViewport} />
      </div>
    </section>
    {draft && <div className="kanban-editor-panel">
      <CardEditor draft={draft} columnTitle={content.columns[draft.columnId]?.title ?? ''}
        onChange={(card) => setDraft({ ...draft, card, invalid: false })}
        onCancel={() => setDraft(null)} onConfirm={confirmCard}
        onMove={() => {
          if (confirmCard()) setDialog({ type: 'move-card', cardId: draft.card.id, columnId: draft.columnId })
        }}
        onDelete={() => { onCommand({ type: 'deleteCard', id: draft.card.id }); setDraft(null) }} />
    </div>}
    {dialog && <BoardDialogs item={dialog} board={content} dispatch={onCommand} onClose={() => setDialog(null)} />}
  </>
}
