import { expect, test } from 'vitest'
import { fitCamera, screenToWorld, worldToScreen, zoomAt } from '../../src/canvas/camera'

test('projects world coordinates and zooms around the pointer in CSS pixels', () => {
  const camera = { center: { x: 14, y: 38 }, zoom: 0.5 }
  const view = { width: 1010, height: 615 }
  const world = { x: -120, y: 250 }
  const cursor = { x: 755, y: 103 }
  expect(screenToWorld(worldToScreen(world, camera, view), camera, view)).toEqual(world)
  expect(screenToWorld(cursor, zoomAt(cursor, 2, camera, view), view)).toEqual(screenToWorld(cursor, camera, view))
  expect(fitCamera(null, view)).toEqual({ center: { x: 0, y: 0 }, zoom: 1 })
  expect(fitCamera({ x: 0, y: 0, width: 1828, height: 1000 }, view).zoom).toBe(0.5)
})
