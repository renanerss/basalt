import type { TextAlign, TextEntity, TextFont, TextSize } from '../domain/canvas'
import { TEXT_FONT_SIZES } from './canvas-gestures'
import { DEFAULT_INK_BY_THEME, type ThemeMode } from './theme/tokens'
import { StampIcon } from './theme/StampIcon'

type StyleValue = Pick<TextEntity, 'color' | 'font' | 'size' | 'align' | 'opacity'>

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

export function TextInspector({
  value,
  theme,
  canReorder,
  onChange,
  onLayer,
}: {
  value: StyleValue
  theme: ThemeMode
  canReorder: boolean
  onChange(patch: Partial<Pick<TextEntity, 'color' | 'font' | 'size' | 'fontSize' | 'align' | 'opacity'>>): void
  onLayer(direction: 'back' | 'backward' | 'forward' | 'front'): void
}) {
  const swatches = [
    DEFAULT_INK_BY_THEME[theme],
    '#e07a68',
    '#5a9a6e',
    '#5b9bd5',
    '#d9922b',
    '#9b8fe8',
  ]
  const activeColor = value.color.toLowerCase() === DEFAULT_INK_BY_THEME.light || value.color.toLowerCase() === DEFAULT_INK_BY_THEME.dark
    ? DEFAULT_INK_BY_THEME[theme]
    : value.color

  return (
    <aside className="text-inspector" role="region" aria-label="Propriedades de texto">
      <div className="inspector-section">
        <span className="inspector-label">Cor</span>
        <div className="inspector-swatches">
          {swatches.map((color) => (
            <button
              key={color}
              type="button"
              className="swatch-button"
              aria-label={'Cor ' + color}
              aria-pressed={activeColor.toLowerCase() === color.toLowerCase()}
              style={{ background: color }}
              onClick={() => onChange({ color })}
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
              aria-pressed={value.font === option.id}
              data-font={option.id}
              onClick={() => onChange({ font: option.id })}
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
              aria-pressed={value.size === option.id}
              onClick={() => onChange({ size: option.id, fontSize: TEXT_FONT_SIZES[option.id] })}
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
              aria-pressed={value.align === option.id}
              onClick={() => onChange({ align: option.id })}
            >
              <StampIcon name={option.icon} size={16} />
            </button>
          ))}
        </div>
      </div>

      <div className="inspector-section">
        <label className="inspector-label" htmlFor="text-opacity">
          Opacidade <output>{value.opacity}</output>
        </label>
        <input
          id="text-opacity"
          type="range"
          min={10}
          max={100}
          value={value.opacity}
          onChange={(event) => onChange({ opacity: Number(event.currentTarget.value) })}
        />
      </div>

      <div className="inspector-section">
        <span className="inspector-label">Camadas</span>
        <div className="inspector-row">
          {layerOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-label={option.label}
              disabled={!canReorder}
              onClick={() => onLayer(option.id)}
            >
              <StampIcon name={option.icon} size={16} />
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}
