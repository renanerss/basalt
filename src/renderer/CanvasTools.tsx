import { useState } from 'react'
import { IMAGE_SHORTCUT, toolShortcuts, type Tool } from './canvas-gestures'
import { StampIcon } from './theme/StampIcon'

type ToolItem = { id: Tool | 'image'; name: string; dividerAfter?: boolean }

const tools: ToolItem[] = [
  { id: 'select', name: 'Selecionar' },
  { id: 'text', name: 'Texto', dividerAfter: true },
  { id: 'note', name: 'Nota' },
  { id: 'rectangle', name: 'Retângulo' },
  { id: 'ellipse', name: 'Elipse' },
  { id: 'connector', name: 'Seta' },
  { id: 'pen', name: 'Caneta', dividerAfter: true },
  { id: 'kanban', name: 'Kanban' },
  { id: 'frame', name: 'Frame' },
  { id: 'image', name: 'Inserir imagem', dividerAfter: true },
  { id: 'hand', name: 'Mão' },
]

const shortcuts = new Map<Tool | 'image', string>([
  ...[...toolShortcuts].map(([key, tool]) => [tool, key.toUpperCase()] as const),
  ['image', IMAGE_SHORTCUT.toUpperCase()],
])

export function CanvasTools({ active, onChange, onImage }: {
  active: Tool
  onChange(tool: Tool, focus: boolean): void
  onImage(): void
}) {
  const [hovered, setHovered] = useState<{ id: string; name: string; shortcut?: string; top: number } | null>(null)

  function showTip(target: HTMLButtonElement, id: string, name: string, shortcut?: string) {
    const parent = target.offsetParent as HTMLElement | null
    const parentScroll = parent?.scrollTop ?? 0
    setHovered({
      id,
      name,
      shortcut,
      top: target.offsetTop - parentScroll + target.offsetHeight / 2,
    })
  }

  return (
    <div className="canvas-tools-wrap">
      <div
        className="canvas-tools"
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Ferramentas do canvas"
        onMouseLeave={() => setHovered(null)}
      >
        {tools.map(({ id, name, dividerAfter }) => {
          const shortcut = shortcuts.get(id)
          return (
            <div key={id} className="tool-slot">
              <button
                type="button"
                aria-label={name}
                aria-keyshortcuts={shortcut}
                aria-pressed={id === 'image' ? undefined : active === id}
                onMouseEnter={(event) => showTip(event.currentTarget, id, name, shortcut)}
                onFocus={(event) => {
                  if (event.currentTarget.matches(':focus-visible')) {
                    showTip(event.currentTarget, id, name, shortcut)
                  }
                }}
                onBlur={() => setHovered((prev) => prev?.id === id ? null : prev)}
                onClick={(event) => {
                  setHovered(null)
                  if (id === 'image') onImage()
                  else onChange(id, event.detail > 0)
                }}
              >
                <StampIcon name={id} size={22} />
              </button>
              {dividerAfter && <span className="tool-divider" aria-hidden="true" />}
            </div>
          )
        })}
      </div>
      {hovered && (
        <div className="tool-tooltip" style={{ top: hovered.top }} aria-hidden="true">
          <span>{hovered.name}</span>
          {hovered.shortcut && <kbd>{hovered.shortcut}</kbd>}
        </div>
      )}
    </div>
  )
}
