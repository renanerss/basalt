import { createKanbanContent } from '../domain/kanban/content'
import { KANBAN_HEIGHT, KANBAN_WIDTH } from './kanban/layout'
import { screenToWorld, type Camera, type Viewport } from '../canvas/camera'
import { deriveConnector, segmentDistance } from '../canvas/connector-geometry'
import { hitsStroke } from '../canvas/stroke'
import type { SpatialIndex } from '../canvas/spatial-index'
import type { Box, CanvasDocument, CanvasEntity, EntityId, FrameEntity, Point, SurfaceColor, TextFont, TextSize } from '../domain/canvas'
import { fonts, fontStack } from './theme/tokens'

export type Tool = 'select' | 'hand' | 'note' | 'rectangle' | 'ellipse' | 'connector' | 'kanban' | 'frame' | 'pen' | 'text'
export const toolShortcuts = new Map<string, Tool>([
  ['v', 'select'],
  ['h', 'hand'],
  ['n', 'note'],
  ['r', 'rectangle'],
  ['o', 'ellipse'],
  ['a', 'connector'],
  ['k', 'kanban'],
  ['f', 'frame'],
  ['p', 'pen'],
  ['t', 'text'],
])
export const IMAGE_SHORTCUT = 'i'
export type Corner = 'nw' | 'ne' | 'sw' | 'se'
export const TEXT_FONT_SIZES: Record<TextSize, number> = { s: 16, m: 22, l: 30, xl: 42 }

function containsBox(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
}

function intersectsBox(a: Box, b: Box): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width &&
    a.y <= b.y + b.height && b.y <= a.y + a.height
}

function pointInBox(p: Point, box: Box): boolean {
  return p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height
}

export function marqueeBox(start: Point, end: Point): Box {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.max(1, Math.abs(end.x - start.x)),
    height: Math.max(1, Math.abs(end.y - start.y)),
  }
}

export function queryMarqueeSelection(marquee: Box, document: CanvasDocument, index: SpatialIndex): EntityId[] {
  const candidates = new Set(index.query(marquee))
  const matched = new Set<EntityId>()
  for (const id of candidates) {
    const entity = document.entities[id]
    if (!entity) continue
    if (entity.kind === 'connector') {
      const geometry = deriveConnector(document, entity)
      if (!geometry) continue
      if (pointInBox(geometry.start, marquee) || pointInBox(geometry.end, marquee)) {
        matched.add(id)
        continue
      }
      const center = { x: marquee.x + marquee.width / 2, y: marquee.y + marquee.height / 2 }
      const halfDiag = Math.hypot(marquee.width, marquee.height) / 2
      if (segmentDistance(center, geometry.start, geometry.end) <= Math.min(marquee.width, marquee.height) / 2 && halfDiag > 0) {
        matched.add(id)
      }
      continue
    }
    if (entity.kind === 'frame') {
      if (containsBox(marquee, entity.box)) matched.add(id)
      continue
    }
    if (intersectsBox(marquee, entity.box)) matched.add(id)
  }
  return document.order.filter((id) => matched.has(id))
}

export function selectionBounds(
  document: CanvasDocument,
  selectedIds: ReadonlySet<EntityId>,
  preview?: ReadonlyMap<EntityId, Box>,
): Box | null {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const id of selectedIds) {
    const entity = document.entities[id]
    if (!entity) continue
    if (entity.kind === 'connector') {
      const geometry = deriveConnector(document, entity, preview)
      if (!geometry) continue
      left = Math.min(left, geometry.start.x, geometry.end.x)
      top = Math.min(top, geometry.start.y, geometry.end.y)
      right = Math.max(right, geometry.start.x, geometry.end.x)
      bottom = Math.max(bottom, geometry.start.y, geometry.end.y)
      continue
    }
    const box = preview?.get(id) ?? entity.box
    left = Math.min(left, box.x)
    top = Math.min(top, box.y)
    right = Math.max(right, box.x + box.width)
    bottom = Math.max(bottom, box.y + box.height)
  }
  return left === Infinity ? null : { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) }
}

export function hitObject(
  screen: Point, camera: Camera, view: Viewport, document: CanvasDocument, index: SpatialIndex, links = true,
): CanvasEntity | undefined {
  const point = screenToWorld(screen, camera, view)
  const radius = links ? 7 / camera.zoom : 0
  const candidates = index.query({ x: point.x - radius, y: point.y - radius, width: 2 * radius, height: 2 * radius })
  let frame: FrameEntity | undefined
  const frameEdge = 5 / camera.zoom
  for (let i = candidates.length - 1; i >= 0; i--) {
    const entity = document.entities[candidates[i]]
    if (entity.kind === 'connector') {
      const geometry = links ? deriveConnector(document, entity) : null
      if (geometry && segmentDistance(point, geometry.start, geometry.end) <= radius) return entity
      continue
    }
    const { x, y, width, height } = entity.box
    if (entity.kind === 'stroke') {
      if (hitsStroke(entity, point, radius)) return entity
      continue
    }
    if (entity.kind === 'frame') {
      if (point.x < x - frameEdge || point.x > x + width + frameEdge ||
        point.y < y - frameEdge || point.y > y + height + frameEdge) continue
      const insideTitle = point.y <= y + 24 && point.x <= x + Math.min(width, Math.max(72, entity.title.length * 8 + 22))
      const onEdge = Math.min(Math.abs(point.x - x), Math.abs(point.x - x - width),
        Math.abs(point.y - y), Math.abs(point.y - y - height)) <= frameEdge
      if ((insideTitle || onEdge) && (!frame || (!frame.parentId && entity.parentId))) frame = entity
      continue
    }
    if (point.x < x || point.x > x + width || point.y < y || point.y > y + height) continue
    if (entity.kind === 'shape' && entity.shape === 'ellipse') {
      if (((point.x - x) * 2 / width - 1) ** 2 + ((point.y - y) * 2 / height - 1) ** 2 > 1) continue
    }
    return entity
  }
  return frame
}

export function makeObject(
  tool: 'note' | 'kanban' | 'rectangle' | 'ellipse',
  point: Point,
  id: string,
  options?: { box?: Box; color?: SurfaceColor },
): Exclude<CanvasEntity, { kind: 'connector' }> {
  if (tool === 'note') {
    const color = options?.color && options.color !== 'amber' ? options.color : undefined
    return {
      id,
      kind: 'note',
      text: '',
      box: options?.box ?? { ...point, width: 160, height: 120 },
      ...(color ? { color } : {}),
    }
  }
  if (tool === 'kanban') {
    return {
      id,
      kind: 'kanban',
      title: 'Kanban',
      box: options?.box ?? { ...point, width: KANBAN_WIDTH, height: KANBAN_HEIGHT },
      content: createKanbanContent(() => crypto.randomUUID()),
    }
  }
  const defaultColor: SurfaceColor = tool === 'rectangle' ? 'teal' : 'slate'
  const color = options?.color && options.color !== defaultColor ? options.color : undefined
  return {
    id,
    kind: 'shape',
    shape: tool,
    box: options?.box ?? { ...point, width: 160, height: 110 },
    ...(color ? { color } : {}),
  }
}

export function dragBox(initial: Box, dx: number, dy: number, corner?: Corner, proportional = false): Box {
  const { x, y, width, height } = initial
  if (!corner) return { x: x + dx, y: y + dy, width, height }
  const west = corner.endsWith('w')
  const north = corner.startsWith('n')
  const widthDelta = west ? -dx : dx
  const heightDelta = north ? -dy : dy
  const ratio = 1 + (widthDelta * width + heightDelta * height) / (width ** 2 + height ** 2)
  const scale = Math.max(Math.min(1, 24 / Math.max(width, height)), ratio)
  const nextWidth = proportional ? width * scale : Math.max(24, width + widthDelta)
  const nextHeight = proportional ? height * scale : Math.max(24, height + heightDelta)
  return {
    x: west ? x + width - nextWidth : x,
    y: north ? y + height - nextHeight : y,
    width: nextWidth,
    height: nextHeight,
  }
}

export function frameBox(start: Point, end: Point): Box {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.max(48, Math.abs(end.x - start.x)),
    height: Math.max(36, Math.abs(end.y - start.y)),
  }
}

export function scaleTextDrag(initial: Box, initialFontSize: number, dx: number, dy: number, corner: Corner): { box: Box; fontSize: number } {
  const box = dragBox(initial, dx, dy, corner, true)
  const fontSize = Math.max(8, Math.min(240, Math.round(initialFontSize * (box.width / initial.width))))
  return { box, fontSize }
}

let measureContext: CanvasRenderingContext2D | null | undefined

export function measureTextBox(text: string, font: TextFont, fontSize: number, wrapWidth?: number): { width: number; height: number } {
  const lineHeight = Math.round(fontSize * 1.25)
  const rawLines = (text || ' ').split('\n')
  if (measureContext === undefined && typeof document !== 'undefined') {
    measureContext = document.createElement('canvas').getContext('2d')
  }
  const ctx = measureContext
  let maxLineWidth = fontSize * 0.6
  if (ctx) {
    ctx.font = `500 ${fontSize}px ${fontStack(fonts[font])}`
    for (const line of rawLines) {
      maxLineWidth = Math.max(maxLineWidth, ctx.measureText(line || ' ').width)
    }
  } else {
    for (const line of rawLines) {
      maxLineWidth = Math.max(maxLineWidth, (line.length || 1) * fontSize * 0.6)
    }
  }
  if (wrapWidth === undefined) {
    return {
      width: Math.max(24, Math.ceil(maxLineWidth) + 8),
      height: Math.max(lineHeight, rawLines.length * lineHeight),
    }
  }
  const width = Math.max(48, Math.ceil(wrapWidth))
  let wrappedLines = 0
  if (ctx) {
    ctx.font = `500 ${fontSize}px ${fontStack(fonts[font])}`
    for (const line of rawLines) {
      const words = line.split(/(\s+)/)
      let current = ''
      let count = 1
      for (const word of words) {
        if (!word) continue
        if (current && ctx.measureText(current + word).width > width - 4) {
          count++
          current = word.trimStart()
        } else {
          current += word
        }
      }
      wrappedLines += count
    }
  } else {
    wrappedLines = rawLines.reduce((acc, line) => acc + Math.max(1, Math.ceil((line.length * fontSize * 0.6) / width)), 0)
  }
  return { width, height: Math.max(lineHeight, wrappedLines * lineHeight) }
}
