import { useEffect, useRef } from 'react'
import { StampIcon } from './theme/StampIcon'

const shortcutGroups = [
  {
    title: 'Ferramentas',
    items: [
      { keys: ['V'], label: 'Selecionar e mover' },
      { keys: ['H'], label: 'Mão (navegar pelo canvas)' },
      { keys: ['N'], label: 'Nota adesiva' },
      { keys: ['R'], label: 'Retângulo' },
      { keys: ['O'], label: 'Elipse' },
      { keys: ['A'], label: 'Seta / Conector' },
      { keys: ['K'], label: 'Quadro Kanban' },
      { keys: ['F'], label: 'Frame agrupador' },
      { keys: ['I'], label: 'Inserir imagem local' },
      { keys: ['P'], label: 'Caneta livre' },
      { keys: ['T'], label: 'Texto livre (ou duplo clique)' },
    ],
  },
  {
    title: 'Edição & Navegação',
    items: [
      { keys: ['Espaço'], label: 'Segurar e arrastar para navegar' },
      { keys: ['Shift', 'Clique'], label: 'Adicionar/remover da seleção' },
      { keys: ['Ctrl', 'A'], label: 'Selecionar tudo' },
      { keys: ['Ctrl', 'C / V'], label: 'Copiar e colar objetos/imagens' },
      { keys: ['Ctrl', 'D'], label: 'Duplicar seleção' },
      { keys: ['Del / ⌫'], label: 'Excluir seleção' },
      { keys: ['Ctrl', 'Z / Y'], label: 'Desfazer / Refazer' },
      { keys: ['Ctrl', '+ / -'], label: 'Aumentar / Reduzir zoom' },
      { keys: ['Ctrl', '0'], label: 'Resetar zoom para 100%' },
      { keys: ['Ctrl', '1'], label: 'Enquadrar toda a cena' },
      { keys: ['Ctrl', 'S'], label: 'Salvar documento .cnv' },
    ],
  },
]

export function ShortcutsDialog({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="modal shortcuts-modal"
      aria-labelledby="shortcuts-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === ref.current) onClose() }}
    >
      <header className="editor-heading">
        <div>
          <p className="column-context">Guia rápido do Basalt</p>
          <h2 id="shortcuts-title">Atalhos de teclado</h2>
        </div>
        <button type="button" className="icon-button" aria-label="Fechar atalhos" onClick={onClose}>
          <StampIcon name="close" />
        </button>
      </header>
      <div className="shortcuts-grid">
        {shortcutGroups.map((group) => (
          <section key={group.title} className="shortcuts-group">
            <h3>{group.title}</h3>
            <ul>
              {group.items.map((item) => (
                <li key={item.label}>
                  <span>{item.label}</span>
                  <span className="shortcut-keys">
                    {item.keys.map((k) => <kbd key={k}>{k}</kbd>)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  )
}
