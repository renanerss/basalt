import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { KanbanContent, Column } from '../domain/kanban/content'
import type { KanbanCommand } from '../domain/kanban/commands'

export type BoardDialog =
  | { type: 'column-name'; column?: Column }
  | { type: 'drop-column'; column: Column }
  | { type: 'move-card'; cardId: string; columnId: string }

function Modal({ children, alert, onClose }: { children: ReactNode; alert: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const target = dialog.current
    target?.showModal()
    return () => target?.close()
  }, [])
  return <dialog className="modal" ref={dialog} role={alert ? 'alertdialog' : 'dialog'} aria-labelledby="modal-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}>{children}</dialog>
}

export function BoardDialogs({ item, board, dispatch, onClose }: {
  item: BoardDialog
  board: KanbanContent
  dispatch: (command: KanbanCommand) => void
  onClose: () => void
}) {
  const [name, setName] = useState(item.type === 'column-name' ? item.column?.title ?? '' : '')
  const [destination, setDestination] = useState(item.type === 'move-card' ? item.columnId : '')
  const [position, setPosition] = useState(0)
  const [invalid, setInvalid] = useState(false)
  const slots = item.type === 'move-card'
    ? (board.columns[destination]?.cardIds.filter((id) => id !== item.cardId).length ?? 0) + 1
    : 0
  const title = item.type === 'column-name' ? (item.column ? 'Renomear coluna' : 'Nova coluna')
    : item.type === 'drop-column' ? 'Excluir coluna com cartões' : 'Mover cartão'

  function confirm() {
    if (item.type === 'column-name') {
      if (!name.trim()) { setInvalid(true); return }
      dispatch(item.column
        ? { type: 'renameColumn', id: item.column.id, title: name }
        : { type: 'addColumn', id: crypto.randomUUID(), title: name })
    } else if (item.type === 'drop-column') {
      dispatch({ type: 'deleteColumn', id: item.column.id })
    } else {
      dispatch({ type: 'moveCard', id: item.cardId, columnId: destination, index: position })
    }
    onClose()
  }

  return <Modal alert={item.type === 'drop-column'} onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); confirm() }} noValidate>
      <h2 id="modal-title">{title}</h2>
      {item.type === 'column-name' && <>
        <label htmlFor="column-name">Nome da coluna</label>
        <input autoFocus id="column-name" value={name} aria-invalid={invalid || undefined}
          onChange={(event) => { setName(event.target.value); setInvalid(false) }} />
        {invalid && <p role="alert" className="field-error">Informe um nome.</p>}
      </>}
      {item.type === 'drop-column' && <p className="modal-description">
        Você vai excluir a coluna “{item.column.title}” com {item.column.cardIds.length} {item.column.cardIds.length === 1 ? 'cartão' : 'cartões'}. Use Ctrl+Z para restaurá-los nesta sessão.
      </p>}
      {item.type === 'move-card' && <>
        <label htmlFor="move-column">Coluna de destino</label>
        <select autoFocus id="move-column" value={destination} onChange={(event) => { setDestination(event.target.value); setPosition(0) }}>
          {board.columnIds.map((id) => <option key={id} value={id}>{board.columns[id].title}</option>)}
        </select>
        <label htmlFor="move-position">Posição</label>
        <select id="move-position" value={position} onChange={(event) => setPosition(Number(event.target.value))}>
          {Array.from({ length: slots }, (_, index) => <option key={index} value={index}>Posição {index + 1}</option>)}
        </select>
      </>}
      <div className="modal-actions">
        <button type="button" autoFocus={item.type === 'drop-column'} onClick={onClose}>Cancelar</button>
        <button type="submit" className={item.type === 'drop-column' ? 'destructive' : 'primary'}>
          {item.type === 'column-name' ? (item.column ? 'Renomear' : 'Criar coluna')
            : item.type === 'drop-column' ? 'Excluir definitivamente' : 'Mover cartão'}
        </button>
      </div>
    </form>
  </Modal>
}
