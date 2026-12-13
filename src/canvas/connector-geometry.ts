import { screenToWorld, type Camera, type Viewport } from './camera'
import type { SpatialIndex } from './spatial-index'
import type { Anchor, Box, CanvasDocument, ConnectorEntity, EntityId, Point, Side } from '../domain/canvas'

export function anchorPoint(box: Box, side: Side): Point {
  const { x, y, width, height } = box
  switch (side) {
    case 'north': return { x: x + width / 2, y }
    case 'east': return { x: x + width, y: y + height / 2 }
    case 'south': return { x: x + width / 2, y: y + height }
    case 'west': return { x, y: y + height / 2 }
  }
}

export function deriveConnector(
  document: CanvasDocument, connector: ConnectorEntity, preview?: ReadonlyMap<EntityId, Box>,
): { start: Point; end: Point } | null {
  const startItem = document.entities[connector.start.itemId]
  const endItem = document.entities[connector.end.itemId]
  if (!startItem || !endItem || startItem.kind === 'connector' || endItem.kind === 'connector') return null
  return {
    start: anchorPoint(preview?.get(startItem.id) ?? startItem.box, connector.start.side),
    end: anchorPoint(preview?.get(endItem.id) ?? endItem.box, connector.end.side),
  }
}

const sides: Side[] = ['north', 'east', 'south', 'west']

export function nearestSide(box: Box, point: Point): Side {
  const distances = [Math.abs(point.y - box.y), Math.abs(point.x - box.x - box.width),
    Math.abs(point.y - box.y - box.height), Math.abs(point.x - box.x)]
  return sides[distances.indexOf(Math.min(...distances))]
}

export function segmentDistance(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x, dy = end.y - start.y
  const squared = dx * dx + dy * dy
  const fraction = squared === 0 ? 0 : Math.max(0, Math.min(1,
    ((point.x - start.x) * dx + (point.y - start.y) * dy) / squared))
  return Math.hypot(point.x - start.x - dx * fraction, point.y - start.y - dy * fraction)
}

export const CONNECTOR_SNAP_PX = 12

function ellipseDistance(box: Box, p: Point): number {
  const a = box.width / 2, b = box.height / 2
  const x = Math.abs(p.x - box.x - a), y = Math.abs(p.y - box.y - b)
  if ((x / a) ** 2 + (y / b) ** 2 <= 1) return 0
  // Closest point on the ellipse. For exterior points the multiplier is nonnegative.
  let low = 0, high = Math.max(a, b) * Math.hypot(x, y)
  for (let i = 0; i < 28; i++) {
    const mid = (low + high) / 2
    if ((a * x / (a * a + mid)) ** 2 + (b * y / (b * b + mid)) ** 2 > 1) low = mid
    else high = mid
  }
  return Math.hypot(x * high / (a * a + high), y * high / (b * b + high))
}

export function pickConnectorAnchor(
  document: CanvasDocument, index: SpatialIndex, cursor: Point, camera: Camera, view: Viewport, excludedId?: EntityId,
): Anchor | null {
  const point = screenToWorld(cursor, camera, view)
  const radius = CONNECTOR_SNAP_PX / camera.zoom
  const candidates = index.query({ x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2 })
  let closest: Anchor | null = null
  let best = Infinity
  for (let i = candidates.length - 1; i >= 0; i--) {
    const id = candidates[i]
    const entity = document.entities[id]
    if (id === excludedId || (entity.kind !== 'shape' && entity.kind !== 'note' && entity.kind !== 'text')) continue
    const { x, y, width, height } = entity.box
    const distance = entity.kind === 'shape' && entity.shape === 'ellipse' ? ellipseDistance(entity.box, point) :
      Math.hypot(Math.max(x - point.x, point.x - x - width, 0), Math.max(y - point.y, point.y - y - height, 0))
    if (distance > radius || distance >= best) continue
    closest = { itemId: id, side: nearestSide(entity.box, point) }
    best = distance
    if (distance === 0) break
  }
  return closest
}
