import { StampIcon } from './theme/StampIcon'
import { useEffect, useRef } from 'react'
import type { Card } from '../domain/kanban/content'

export type CardDraft = { card: Card; columnId: string; isNew: boolean; invalid: boolean }

export function CardEditor({ draft, columnTitle, onChange, onConfirm, onCancel, onMove, onDelete }: {
  draft: CardDraft
  columnTitle: string
  onChange: (card: Card) => void
  onConfirm: () => void
  onCancel: () => void
  onMove: () => void
  onDelete: () => void
}) {
  const titleField = useRef<HTMLInputElement>(null)
  const { card, isNew, invalid } = draft
  useEffect(() => { titleField.current?.focus() }, [card.id])
  return (
    <aside className="card-editor" aria-labelledby="editor-title">
      <header className="editor-heading">
        <div>
          <p className="column-context">{columnTitle}</p>
          <h2 id="editor-title">{isNew ? 'Novo cartão' : 'Editar cartão'}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Fechar painel"><StampIcon name="close" /></button>
      </header>
      <form onSubmit={(event) => { event.preventDefault(); onConfirm() }} noValidate>
        <label htmlFor="card-title">Título</label>
        <input id="card-title" ref={titleField} value={card.title} required aria-invalid={invalid || undefined}
          aria-describedby={invalid ? 'card-title-error' : undefined}
          onChange={(event) => onChange({ ...card, title: event.target.value })} />
        {invalid && <p className="field-error" id="card-title-error" role="alert">Informe um título.</p>}
        <label htmlFor="card-description">Descrição</label>
        <textarea id="card-description" value={card.description} rows={8}
          onChange={(event) => onChange({ ...card, description: event.target.value })} />
        <div className="editor-actions">
          <button type="submit" className="primary">{isNew ? 'Criar cartão' : 'Confirmar edição'}</button>
          <button type="button" onClick={onCancel}>Cancelar</button>
        </div>
      </form>
      {!isNew && <div className="editor-secondary">
        <button type="button" onClick={onMove}>Mover cartão</button>
        <button type="button" className="danger-text" onClick={onDelete}>Excluir cartão</button>
      </div>}
    </aside>
  )
}
