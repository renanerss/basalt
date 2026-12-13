import { expect, test } from 'vitest'
import { buildStrokeOutline, hitsStroke, makeStroke, stabilizeStrokePoint } from '../../src/canvas/stroke'

test('builds smooth Chaikin spline ribbon outlines and circle taps', () => {
  const tap = buildStrokeOutline([{ x: 10, y: 12 }], 6)
  expect(tap).toEqual({ kind: 'circle', x: 10, y: 12, r: 3 })

  const curve = buildStrokeOutline(
    [
      { x: 0, y: 0 },
      { x: 18, y: 4 },
      { x: 35, y: 20 },
      { x: 52, y: 48 },
    ],
    8,
  )
  expect(curve.kind).toBe('poly')
  if (curve.kind === 'poly') {
    expect(curve.coords.length).toBeGreaterThan(40)
    expect(curve.coords.every(Number.isFinite)).toBe(true)
  }

  const stabilized = stabilizeStrokePoint({ x: 0, y: 0 }, { x: 10, y: 0 }, 0.5)
  expect(stabilized).toEqual({ x: 5, y: 0 })

  const entity = makeStroke('s1', [{ x: 10, y: 10 }, { x: 40, y: 30 }], '#235b4e', 6)
  expect(hitsStroke(entity, { x: 25, y: 20 }, 2)).toBe(true)
})
