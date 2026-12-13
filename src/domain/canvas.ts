import { visit } from 'jsonc-parser'
import { ids, record, validateKanbanContent, type KanbanContent } from './kanban/content'

export type EntityId = string
export type Point = { x: number; y: number }
export type Box = Point & { width: number; height: number }
export type Side = 'north' | 'east' | 'south' | 'west'
export type Anchor = { itemId: EntityId; side: Side }
export const SURFACE_COLORS = ['amber', 'teal', 'slate', 'coral', 'lavender', 'sand'] as const
export type SurfaceColor = (typeof SURFACE_COLORS)[number]
export type NoteEntity = { id: EntityId; kind: 'note'; box: Box; text: string; color?: SurfaceColor }
export type ShapeEntity = { id: EntityId; kind: 'shape'; box: Box; shape: 'rectangle' | 'ellipse'; color?: SurfaceColor; text?: string }
export type ConnectorEntity = { id: EntityId; kind: 'connector'; start: Anchor; end: Anchor }
export type KanbanEntity = { id: EntityId; kind: 'kanban'; box: Box; title: string; content: KanbanContent }
export type FrameEntity = { id: EntityId; kind: 'frame'; box: Box; title: string; parentId?: EntityId }
export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp'
export type ImageEntity = { id: EntityId; kind: 'image'; box: Box; mime: ImageMime; data: string; sha256: string }
export type StrokePoint = Point & { pressure?: number }
export type StrokeEntity = { id: EntityId; kind: 'stroke'; box: Box; points: StrokePoint[]; color: string; width: number }
export type TextFont = 'hand' | 'sans' | 'mono'
export type TextSize = 's' | 'm' | 'l' | 'xl'
export type TextAlign = 'left' | 'center' | 'right'
export type TextEntity = {
  id: EntityId
  kind: 'text'
  box: Box
  text: string
  color: string
  font: TextFont
  size: TextSize
  fontSize: number
  align: TextAlign
  opacity: number
  wrap: boolean
}
export type BoxEntity = (NoteEntity | ShapeEntity | KanbanEntity | FrameEntity | ImageEntity | StrokeEntity | TextEntity) & { parentId?: EntityId }
export type CanvasEntity = BoxEntity | ConnectorEntity
export type CanvasDocument = { format: 'cnv'; version: 1 | 2; order: EntityId[]; entities: Record<EntityId, CanvasEntity> }
export type DecodeError = 'invalid-json' | 'invalid-canvas' | 'unsupported-version'
export type CanvasDecode = { ok: true; document: CanvasDocument } | { ok: false; code: DecodeError }

export function createEmptyCanvas(): CanvasDocument {
  return { format: 'cnv', version: 1, order: [], entities: {} }
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readBox(value: unknown): Box | null {
  if (!record(value)) return null
  const { x, y, width, height } = value
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height) || width <= 0 || height <= 0) return null
  return { x, y, width, height }
}

function readAnchor(value: unknown): Anchor | null {
  if (!record(value) || typeof value.itemId !== 'string' || !value.itemId) return null
  const { itemId, side } = value
  return side === 'north' || side === 'east' || side === 'south' || side === 'west' ? { itemId, side } : null
}

export function imageMime(bytes: Uint8Array): ImageMime | undefined {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp'
}

function isSurfaceColor(value: unknown): value is SurfaceColor {
  return typeof value === 'string' && (SURFACE_COLORS as readonly string[]).includes(value)
}

function readEntity(id: EntityId, value: unknown, version: 1 | 2): CanvasEntity | null {
  if (!record(value) || value.id !== id) return null
  const { kind } = value
  if (kind === 'connector') {
    const start = readAnchor(value.start)
    const end = readAnchor(value.end)
    return start && end && start.itemId !== end.itemId ? { id, kind, start, end } : null
  }
  const box = readBox(value.box)
  if (!box) return null
  if (value.parentId !== undefined && (version === 1 || typeof value.parentId !== 'string' || !value.parentId)) return null
  const base = value.parentId === undefined ? { id, box } : { id, box, parentId: value.parentId as string }
  if (kind === 'note' && typeof value.text === 'string') {
    if (value.color !== undefined && (version === 1 || !isSurfaceColor(value.color))) return null
    return value.color === undefined ? { ...base, kind, text: value.text } : { ...base, kind, text: value.text, color: value.color }
  }
  if (kind === 'shape' && (value.shape === 'rectangle' || value.shape === 'ellipse')) {
    if (value.color !== undefined && (version === 1 || !isSurfaceColor(value.color))) return null
    if (value.text !== undefined && (version === 1 || typeof value.text !== 'string')) return null
    return {
      ...base,
      kind,
      shape: value.shape,
      ...(value.color !== undefined ? { color: value.color } : {}),
      ...(value.text !== undefined ? { text: value.text } : {}),
    }
  }
  if (kind === 'kanban' && typeof value.title === 'string' && value.title.trim()) {
    const content = validateKanbanContent(value.content)
    if (content) return { ...base, kind, title: value.title, content }
  }
  if (version === 1) return null
  if (kind === 'frame' && typeof value.title === 'string' && value.title.trim()) return { ...base, kind, title: value.title }
  if (kind === 'image') {
    const { mime, data, sha256 } = value
    if ((mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') ||
      typeof data !== 'string' || !data.length || data.length % 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return null
    return { ...base, kind, mime, data, sha256 }
  }
  if (kind === 'stroke') {
    const { points, color, width } = value
    if (!Array.isArray(points) || !points.length ||
      typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) || !finite(width) || width < 1 || width > 32) return null
    const samples: StrokePoint[] = []
    for (const point of points) {
      if (!record(point) || !finite(point.x) || !finite(point.y) || point.x < 0 || point.x > box.width ||
        point.y < 0 || point.y > box.height) return null
      if (point.pressure === undefined) samples.push({ x: point.x, y: point.y })
      else {
        if (!finite(point.pressure) || point.pressure < 0 || point.pressure > 1) return null
        samples.push({ x: point.x, y: point.y, pressure: point.pressure })
      }
    }
    return { ...base, kind, points: samples, color, width }
  }
  if (kind === 'text') {
    const { text, color, font, size, fontSize, align, opacity, wrap } = value
    if (
      typeof text !== 'string' ||
      typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color) ||
      (font !== 'hand' && font !== 'sans' && font !== 'mono') ||
      (size !== 's' && size !== 'm' && size !== 'l' && size !== 'xl') ||
      !finite(fontSize) || fontSize < 8 || fontSize > 240 ||
      (align !== 'left' && align !== 'center' && align !== 'right') ||
      !finite(opacity) || opacity < 0 || opacity > 100 ||
      typeof wrap !== 'boolean'
    ) return null
    return { ...base, kind, text, color, font, size, fontSize, align, opacity, wrap }
  }
  return null
}

export function validateCanvas(parsed: unknown): CanvasDecode {
  const invalid = { ok: false, code: 'invalid-canvas' } as const
  if (!record(parsed) || parsed.format !== 'cnv') return invalid
  const { version } = parsed
  if (version !== 1 && version !== 2) {
    return Number.isInteger(parsed.version) ? { ok: false, code: 'unsupported-version' } : invalid
  }
  const { order, entities: raw } = parsed
  if (!ids(order) || !record(raw) || Object.keys(raw).length !== order.length) return invalid
  const entities: CanvasDocument['entities'] = Object.create(null)
  for (const id of order) {
    if (!Object.hasOwn(raw, id) || Object.hasOwn(entities, id)) return invalid
    const entity = readEntity(id, raw[id], version)
    if (!entity) return invalid
    entities[id] = entity
  }
  for (const entity of Object.values(entities)) {
    if (entity.kind !== 'connector') {
      if (!entity.parentId) continue
      const parent = entities[entity.parentId]
      if (parent?.kind !== 'frame' || parent === entity) return invalid
      if (parent.parentId && (entity.kind === 'frame' || entities[parent.parentId]?.kind !== 'frame')) return invalid
      continue
    }
    for (const { itemId } of [entity.start, entity.end]) {
      const target = entities[itemId]
      if (target?.kind !== 'shape' && target?.kind !== 'note' && target?.kind !== 'text') return invalid
    }
  }
  return { ok: true, document: { format: 'cnv', version, order, entities } }
}

function hasDuplicateMembers(source: string) {
  const objectKeys: Set<string>[] = []
  let duplicate = false
  // JSON.parse has already validated strict JSON, including the member name escapes.
  visit(source, {
    onObjectBegin() { objectKeys.push(new Set()) },
    onObjectProperty(name) {
      const current = objectKeys.at(-1)!
      if (current.has(name)) duplicate = true
      current.add(name)
    },
    onObjectEnd() { objectKeys.pop() },
  })
  return duplicate
}

export function decodeCanvas(text: string): CanvasDecode {
  const source = text.replace(/^\uFEFF/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch {
    return { ok: false, code: 'invalid-json' }
  }
  const result = validateCanvas(parsed)
  if (!result.ok) return result
  try {
    return hasDuplicateMembers(source) ? { ok: false, code: 'invalid-canvas' } : result
  } catch {
    return { ok: false, code: 'invalid-canvas' }
  }
}

export function encodeCanvas(document: CanvasDocument): string {
  return JSON.stringify(document, null, 2) + '\n'
}
