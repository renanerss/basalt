import { worldToScreen, type Camera, type Viewport } from '../canvas/camera'
import { anchorPoint, deriveConnector } from '../canvas/connector-geometry'
import type { Anchor, CanvasDocument, ConnectorEntity, EntityId, Point } from '../domain/canvas'

export type Endpoint = 'start' | 'end'
type Attachment = { kind: 'create'; start: Anchor; waiting: boolean } |
  { kind: 'reconnect'; entity: ConnectorEntity; endpoint: Endpoint }
export type ConnectorGesture = {
  type: 'connector'; pointer: number; start: Point; dragged: boolean; attachment: Attachment
}
export type ConnectorGuide = { start: Point; end: Point; snapped?: Point; connectorId?: EntityId }

export function fixedAnchor(attachment: Attachment): Anchor {
  if (attachment.kind === 'create') return attachment.start
  return attachment.entity[attachment.endpoint === 'start' ? 'end' : 'start']
}

export function pointAtAnchor(document: CanvasDocument, anchor: Anchor): Point | undefined {
  const target = document.entities[anchor.itemId]
  if (target?.kind === 'shape' || target?.kind === 'note') return anchorPoint(target.box, anchor.side)
}

export function connectorGuide(document: CanvasDocument, attachment: Attachment, cursor: Point, anchor: Anchor | null): ConnectorGuide | undefined {
  const fixed = pointAtAnchor(document, fixedAnchor(attachment))
  if (!fixed) return
  const snapped = anchor ? pointAtAnchor(document, anchor) : undefined
  const moving = snapped ?? cursor
  if (attachment.kind === 'create') return { start: fixed, end: moving, snapped }
  return { ...(attachment.endpoint === 'start' ? { start: moving, end: fixed } : { start: fixed, end: moving }),
    snapped, connectorId: attachment.entity.id }
}

export function hitConnectorHandle(
  document: CanvasDocument, entity: ConnectorEntity, cursor: Point, camera: Camera, view: Viewport,
): Endpoint | undefined {
  const line = deriveConnector(document, entity)
  if (!line) return
  const distance = (end: Point) => {
    const screen = worldToScreen(end, camera, view)
    return Math.hypot(screen.x - cursor.x, screen.y - cursor.y)
  }
  const start = distance(line.start), end = distance(line.end)
  if (Math.min(start, end) <= 10) return start < end ? 'start' : 'end'
}
