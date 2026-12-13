import type { RefObject } from 'react'
import { SURFACE_COLORS, type SurfaceColor, type TextAlign, type TextEntity, type TextFont, type TextSize } from '../domain/canvas'
import { TEXT_FONT_SIZES, type Tool } from './canvas-gestures'
import { DEFAULT_INK_BY_THEME, INK_SWATCHES_BY_THEME, SURFACE_PALETTE, type ThemeMode } from './theme/tokens'
import { StampIcon } from './theme/StampIcon'

export type TextStyleValue = Pick<TextEntity, 'color' | 'font' | 'size' | 'align' | 'opacity'>

const fontOptions: { id: TextFont; label: string; sample: string }[] = [
  { id: 'hand', label: 'Fonte manuscrita', sample: 'Aa' },
  { id: 'sans', label: 'Fonte Sans', sample: 'Aa' },
  { id: 'mono', label: 'Fonte Mono', sample: '</>' },
]

const sizeOptions: { id: TextSize; label: string; title: string }[] = [
  { id: 's', label: 'S', title: 'Tamanho S' },
  { id: 'm', label: 'M', title: 'Tamanho M' },
  { id: 'l', label: 'L', title: 'Tamanho L' },
  { id: 'xl', label: 'XL', title: 'Tamanho XL' },
]

const alignOptions: { id: TextAlign; label: string; icon: 'align-left' | 'align-center' | 'align-right' }[] = [
  { id: 'left', label: 'Alinhar à esquerda', icon: 'align-left' },
  { id: 'center', label: 'Centralizar texto', icon: 'align-center' },
  { id: 'right', label: 'Alinhar à direita', icon: 'align-right' },
]

const layerOptions: { id: 'back' | 'backward' | 'forward' | 'front'; label: string; icon: 'layer-back' | 'layer-backward' | 'layer-forward' | 'layer-front' }[] = [
  { id: 'back', label: 'Enviar para trás', icon: 'layer-back' },
  { id: 'backward', label: 'Recuar uma camada', icon: 'layer-backward' },
  { id: 'forward', label: 'Avançar uma camada', icon: 'layer-forward' },
  { id: 'front', label: 'Trazer para frente', icon: 'layer-front' },
]

const penPresetWidths = [
  { width: 2, label: 'Traço fino' },
  { width: 4, label: 'Traço médio' },
  { width: 10, label: 'Traço largo' },
]

export type InspectorContext = {
  tool: Tool
  theme: ThemeMode
  selectedCount: number
  canDuplicate: boolean
  canReorder: boolean
  // Surface color (notes & shapes)
  showSurfaceColor: boolean
  activeSurfaceColor?: SurfaceColor
  onSurfaceColor(color: SurfaceColor): void
  // Pen options
  showPen: boolean
  inkStyle: { color: string; width: number }
  onInkChange(next: { color?: string; width?: number }): void
  // Frame title
  frameInfo?: { id: string; title: string }
  frameTitleInputRef: RefObject<HTMLInputElement | null>
  onFrameRename(id: string, title: string): void
  onReturnFocus(): void
  // Text options
  showText: boolean
  textValue: TextStyleValue
  onTextChange(patch: Partial<Pick<TextEntity, 'color' | 'font' | 'size' | 'fontSize' | 'align' | 'opacity'>>): void
  // Common object actions
  onLayer(direction: 'back' | 'backward' | 'forward' | 'front'): void
  onDuplicate(): void
  onDelete(): void
}

export function CanvasInspector(props: InspectorContext) {
  const {
    theme,
    selectedCount,
    canDuplicate,
    canReorder,
    showSurfaceColor,
    activeSurfaceColor,
    onSurfaceColor,
    showPen,
    inkStyle,
    onInkChange,
    frameInfo,
    frameTitleInputRef,
    onFrameRename,
    onReturnFocus,
    showText,
    textValue,
    onTextChange,
    onLayer,
    onDuplicate,
    onDelete,
  } = props

  if (!showText && !showPen && !showSurfaceColor && !frameInfo && selectedCount === 0) {
    return null
  }

  const regionLabel = showText
    ? 'Propriedades de texto'
    : showPen
      ? 'Opções da caneta'
      : frameInfo
        ? 'Opções do frame'
        : 'Propriedades da seleção'

  const textSwatches = [
    DEFAULT_INK_BY_THEME[theme],
    '#e07a68',
    '#5a9a6e',
    '#5b9bd5',
    '#d9922b',
    '#9b8fe8',
  ]
  const activeTextColor = textValue.color.toLowerCase() === DEFAULT_INK_BY_THEME.light ||
    textValue.color.toLowerCase() === DEFAULT_INK_BY_THEME.dark
    ? DEFAULT_INK_BY_THEME[theme]
    : textValue.color

  const penSwatches = INK_SWATCHES_BY_THEME[theme]
  const activeInkColor = inkStyle.color.toLowerCase() === DEFAULT_INK_BY_THEME.light ||
    inkStyle.color.toLowerCase() === DEFAULT_INK_BY_THEME.dark
    ? DEFAULT_INK_BY_THEME[theme]
    : inkStyle.color

  return (
    <aside className="text-inspector canvas-inspector" role="region" aria-label={regionLabel}>
      {selectedCount > 1 && (
        <div className="inspector-badge">{selectedCount} itens selecionados</div>
      )}

      {frameInfo && (
        <div className="inspector-section">
          <label className="inspector-label" htmlFor="frame-title-input">Título</label>
          <input
            id="frame-title-input"
            className="inspector-input"
            key={frameInfo.id + ':' + frameInfo.title}
            ref={frameTitleInputRef}
            defaultValue={frameInfo.title}
            maxLength={100}
            onBlur={(event) => {
              const nextTitle = event.currentTarget.value.trim()
              event.currentTarget.value = nextTitle || frameInfo.title
              if (nextTitle) onFrameRename(frameInfo.id, nextTitle)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') event.currentTarget.value = frameInfo.title
              if (event.key === 'Escape' || event.key === 'Enter') onReturnFocus()
            }}
          />
        </div>
      )}

      {showSurfaceColor && (
        <div className="inspector-section">
          <span className="inspector-label">Cor do objeto</span>
          <div className="inspector-swatches">
            {SURFACE_COLORS.map((key) => {
              const entry = SURFACE_PALETTE[theme][key]
              return (
                <button
                  key={key}
                  type="button"
                  className="swatch-button"
                  aria-label={'Cor ' + entry.label}
                  title={entry.label}
                  aria-pressed={activeSurfaceColor === key}
                  style={{ background: entry.fill, borderColor: entry.border }}
                  onClick={() => onSurfaceColor(key)}
                />
              )
            })}
          </div>
        </div>
      )}

      {showPen && (
        <>
          <div className="inspector-section">
            <span className="inspector-label">Cor do traço</span>
            <div className="inspector-swatches">
              {penSwatches.map((swatch) => (
                <button
                  key={swatch.color}
                  type="button"
                  className="swatch-button"
                  aria-label={'Tinta ' + swatch.label}
                  title={swatch.label}
                  aria-pressed={activeInkColor.toLowerCase() === swatch.color.toLowerCase()}
                  style={{ background: swatch.color }}
                  onClick={() => onInkChange({ color: swatch.color })}
                />
              ))}
              <input
                type="color"
                className="custom-color-swatch"
                aria-label="Cor"
                title="Cor personalizada"
                value={activeInkColor}
                onChange={(event) => onInkChange({ color: event.currentTarget.value })}
              />
            </div>
          </div>

          <div className="inspector-section">
            <label className="inspector-label" htmlFor="pen-width-range">
              Espessura <output>{inkStyle.width} px</output>
            </label>
            <div className="inspector-row">
              {penPresetWidths.map((preset) => (
                <button
                  key={preset.width}
                  type="button"
                  aria-label={preset.label}
                  aria-pressed={inkStyle.width === preset.width}
                  onClick={() => onInkChange({ width: preset.width })}
                >
                  <span className="stroke-dot" style={{ width: Math.min(14, preset.width + 3), height: Math.min(14, preset.width + 3) }} />
                </button>
              ))}
            </div>
            <input
              id="pen-width-range"
              type="range"
              min={1}
              max={32}
              value={inkStyle.width}
              onChange={(event) => onInkChange({ width: event.currentTarget.valueAsNumber })}
            />
          </div>
        </>
      )}

      {showText && (
        <>
          <div className="inspector-section">
            <span className="inspector-label">Cor</span>
            <div className="inspector-swatches">
              {textSwatches.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="swatch-button"
                  aria-label={'Cor ' + color}
                  aria-pressed={activeTextColor.toLowerCase() === color.toLowerCase()}
                  style={{ background: color }}
                  onClick={() => onTextChange({ color })}
                />
              ))}
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">Família da fonte</span>
            <div className="inspector-row">
              {fontOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={textValue.font === option.id}
                  data-font={option.id}
                  onClick={() => onTextChange({ font: option.id })}
                >
                  {option.sample}
                </button>
              ))}
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">Tamanho da fonte</span>
            <div className="inspector-row">
              {sizeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={option.title}
                  aria-pressed={textValue.size === option.id}
                  onClick={() => onTextChange({ size: option.id, fontSize: TEXT_FONT_SIZES[option.id] })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="inspector-section">
            <span className="inspector-label">Alinhamento do texto</span>
            <div className="inspector-row">
              {alignOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={textValue.align === option.id}
                  onClick={() => onTextChange({ align: option.id })}
                >
                  <StampIcon name={option.icon} size={16} />
                </button>
              ))}
            </div>
          </div>

          <div className="inspector-section">
            <label className="inspector-label" htmlFor="text-opacity">
              Opacidade <output>{textValue.opacity}</output>
            </label>
            <input
              id="text-opacity"
              type="range"
              min={10}
              max={100}
              value={textValue.opacity}
              onChange={(event) => onTextChange({ opacity: Number(event.currentTarget.value) })}
            />
          </div>
        </>
      )}

      {(showText || selectedCount > 0) && (
        <div className="inspector-section">
          <span className="inspector-label">Camadas</span>
          <div className="inspector-row">
            {layerOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-label={option.label}
                title={option.label}
                disabled={!canReorder}
                onClick={() => onLayer(option.id)}
              >
                <StampIcon name={option.icon} size={16} />
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedCount > 0 && (
        <div className="inspector-actions">
          <button
            type="button"
            className="inspector-action-btn"
            aria-label="Duplicar seleção"
            title="Duplicar (Ctrl+D)"
            disabled={!canDuplicate}
            onClick={onDuplicate}
          >
            <StampIcon name="duplicate" size={15} /> Duplicar
          </button>
          <button
            type="button"
            className="inspector-action-btn danger-action"
            aria-label="Excluir seleção"
            title="Excluir (Delete)"
            onClick={onDelete}
          >
            <StampIcon name="trash" size={15} /> Excluir
          </button>
        </div>
      )}
    </aside>
  )
}
