import type { Box, CanvasDocument, Point } from '../domain/canvas'

export type Camera = { center: Point; zoom: number }
export type Viewport = { width: number; height: number }

export function worldToScreen(point: Point, camera: Camera, view: Viewport): Point {
  return {
    x: (point.x - camera.center.x) * camera.zoom + view.width / 2,
    y: (point.y - camera.center.y) * camera.zoom + view.height / 2,
  }
}

export function screenToWorld(point: Point, camera: Camera, view: Viewport): Point {
  return {
    x: (point.x - view.width / 2) / camera.zoom + camera.center.x,
    y: (point.y - view.height / 2) / camera.zoom + camera.center.y,
  }
}

export function zoomAt(point: Point, zoom: number, camera: Camera, view: Viewport): Camera {
  zoom = Math.max(0.02, Math.min(4, zoom))
  const anchor = screenToWorld(point, camera, view)
  return {
    zoom,
    center: { x: anchor.x - (point.x - view.width / 2) / zoom, y: anchor.y - (point.y - view.height / 2) / zoom },
  }
}

export function fitCamera(bounds: Box | null, view: Viewport): Camera {
  if (!bounds) return { center: { x: 0, y: 0 }, zoom: 1 }
  return {
    center: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
    zoom: Math.max(0.02, Math.min(1, (view.width - 96) / bounds.width, (view.height - 96) / bounds.height)),
  }
}

export function sceneBounds(document: CanvasDocument): Box | null {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const entity of Object.values(document.entities)) {
    if (entity.kind === 'connector') continue
    const { x, y, width, height } = entity.box
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x + width)
    bottom = Math.max(bottom, y + height)
  }
  return left === Infinity ? null : { x: left, y: top, width: right - left, height: bottom - top }
}
