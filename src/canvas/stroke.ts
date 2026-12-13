import type { Point, StrokeEntity, StrokePoint } from '../domain/canvas'

export function strokeRadius(width: number, pressure?: number) {
  return (width / 2) * (pressure === undefined ? 1 : 0.25 + 0.75 * pressure)
}

export function stabilizeStrokePoint(previous: Point, target: Point, streamline = 0.42): Point {
  const alpha = 1 - Math.max(0, Math.min(0.85, streamline))
  return {
    x: previous.x + (target.x - previous.x) * alpha,
    y: previous.y + (target.y - previous.y) * alpha,
  }
}

export function makeStroke(id: string, points: StrokePoint[], color: string, width: number): StrokeEntity {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const { x, y } of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const pad = width / 2 + 1
  return {
    id,
    kind: 'stroke',
    color,
    width,
    box: { x: left - pad, y: top - pad, width: right - left + pad * 2, height: bottom - top + pad * 2 },
    points: points.map((point) => ({ ...point, x: point.x - left + pad, y: point.y - top + pad })),
  }
}

export function hitsStroke(entity: StrokeEntity, point: Point, tolerance: number) {
  const x = point.x - entity.box.x, y = point.y - entity.box.y
  let previous = entity.points[0]
  for (const sample of entity.points) {
    const dx = sample.x - previous.x, dy = sample.y - previous.y
    const distance = dx * dx + dy * dy
    const t = distance ? Math.min(1, Math.max(0, ((x - previous.x) * dx + (y - previous.y) * dy) / distance)) : 0
    const start = strokeRadius(entity.width, previous.pressure)
    const end = strokeRadius(entity.width, sample.pressure)
    if (Math.hypot(x - previous.x - t * dx, y - previous.y - t * dy) <= tolerance + start + t * (end - start)) return true
    previous = sample
  }
  return false
}

function lerpPressure(a?: number, b?: number, t = 0.5): number | undefined {
  if (a === undefined && b === undefined) return undefined
  const pa = a ?? 0.5
  const pb = b ?? 0.5
  return pa + (pb - pa) * t
}

function chaikinSubdivide(points: readonly StrokePoint[], passes = 2): StrokePoint[] {
  let current = [...points]
  for (let pass = 0; pass < passes; pass++) {
    if (current.length < 3) break
    const next: StrokePoint[] = [current[0]]
    for (let i = 0; i < current.length - 1; i++) {
      const p0 = current[i]
      const p1 = current[i + 1]
      const qx = 0.75 * p0.x + 0.25 * p1.x
      const qy = 0.75 * p0.y + 0.25 * p1.y
      const rx = 0.25 * p0.x + 0.75 * p1.x
      const ry = 0.25 * p0.y + 0.75 * p1.y
      const qp = lerpPressure(p0.pressure, p1.pressure, 0.25)
      const rp = lerpPressure(p0.pressure, p1.pressure, 0.75)
      next.push(qp === undefined ? { x: qx, y: qy } : { x: qx, y: qy, pressure: qp })
      next.push(rp === undefined ? { x: rx, y: ry } : { x: rx, y: ry, pressure: rp })
    }
    next.push(current[current.length - 1])
    current = next
  }
  return current
}

export type StrokeOutline =
  | { kind: 'circle'; x: number; y: number; r: number }
  | { kind: 'poly'; coords: number[] }

export function buildStrokeOutline(points: readonly StrokePoint[], width: number, offset: Point = { x: 0, y: 0 }): StrokeOutline {
  const baseRadius = Math.max(0.5, width / 2)
  if (!points.length) return { kind: 'circle', x: offset.x, y: offset.y, r: baseRadius }

  const filtered: StrokePoint[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const prev = filtered[filtered.length - 1]
    const cur = points[i]
    if (Math.hypot(cur.x - prev.x, cur.y - prev.y) >= 0.35 || i === points.length - 1) {
      filtered.push(cur)
    }
  }

  if (filtered.length === 1 || (filtered.length === 2 && Math.hypot(filtered[1].x - filtered[0].x, filtered[1].y - filtered[0].y) < 0.5)) {
    const p = filtered[0]
    return { kind: 'circle', x: offset.x + p.x, y: offset.y + p.y, r: strokeRadius(width, p.pressure) }
  }

  const spline = chaikinSubdivide(filtered, 2)
  const n = spline.length
  const segLengths = new Array<number>(n).fill(0)
  const cumLengths = new Array<number>(n).fill(0)
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(spline[i].x - spline[i - 1].x, spline[i].y - spline[i - 1].y)
    segLengths[i] = d
    cumLengths[i] = cumLengths[i - 1] + d
  }
  const totalLength = cumLengths[n - 1]
  if (totalLength < 0.5) {
    const p = spline[0]
    return { kind: 'circle', x: offset.x + p.x, y: offset.y + p.y, r: strokeRadius(width, p.pressure) }
  }

  const hasHardwarePressure = filtered.some((pt) => pt.pressure !== undefined)
  const radii = new Array<number>(n)

  if (hasHardwarePressure) {
    for (let i = 0; i < n; i++) {
      radii[i] = Math.max(0.5, strokeRadius(width, spline[i].pressure))
    }
  } else {
    // Excalidraw-style organic mouse dynamics: subtle thinning on fast sweeps + gentle tip taper
    const refStep = Math.max(1.2, width * 0.35)
    for (let i = 0; i < n; i++) {
      const localStep = i === 0 ? segLengths[1] : i === n - 1 ? segLengths[n - 1] : (segLengths[i] + segLengths[i + 1]) * 0.5
      const speed = Math.min(1, localStep / (refStep * 2.4))
      let r = baseRadius * (1.03 - 0.24 * speed)
      if (totalLength > width * 2.2) {
        const taperIn = Math.min(width * 1.4, totalLength * 0.16)
        const taperOut = Math.min(width * 1.8, totalLength * 0.2)
        const distFromStart = cumLengths[i]
        const distFromEnd = totalLength - cumLengths[i]
        if (distFromStart < taperIn && taperIn > 0) {
          const t = distFromStart / taperIn
          r *= 0.62 + 0.38 * (1 - (1 - t) * (1 - t))
        }
        if (distFromEnd < taperOut && taperOut > 0) {
          const t = distFromEnd / taperOut
          r *= 0.58 + 0.42 * (1 - (1 - t) * (1 - t))
        }
      }
      radii[i] = Math.max(0.5, r)
    }
    // Smooth radius transitions so width never ripples
    const smoothed = [...radii]
    for (let i = 1; i < n - 1; i++) {
      smoothed[i] = 0.25 * radii[i - 1] + 0.5 * radii[i] + 0.25 * radii[i + 1]
    }
    for (let i = 0; i < n; i++) radii[i] = smoothed[i]
  }

  const leftPts: Point[] = new Array(n)
  const rightPts: Point[] = new Array(n)
  const normals: Point[] = new Array(n)

  for (let i = 0; i < n; i++) {
    let tx = 0, ty = 0
    if (i === 0) {
      tx = spline[1].x - spline[0].x
      ty = spline[1].y - spline[0].y
    } else if (i === n - 1) {
      tx = spline[n - 1].x - spline[n - 2].x
      ty = spline[n - 1].y - spline[n - 2].y
    } else {
      const d0x = spline[i].x - spline[i - 1].x
      const d0y = spline[i].y - spline[i - 1].y
      const l0 = Math.hypot(d0x, d0y) || 1
      const d1x = spline[i + 1].x - spline[i].x
      const d1y = spline[i + 1].y - spline[i].y
      const l1 = Math.hypot(d1x, d1y) || 1
      tx = d0x / l0 + d1x / l1
      ty = d0y / l0 + d1y / l1
      if (Math.hypot(tx, ty) < 1e-4) {
        tx = d1x
        ty = d1y
      }
    }
    const len = Math.hypot(tx, ty) || 1
    const nx = -ty / len
    const ny = tx / len
    normals[i] = { x: nx, y: ny }
    const px = offset.x + spline[i].x
    const py = offset.y + spline[i].y
    const r = radii[i]
    leftPts[i] = { x: px + nx * r, y: py + ny * r }
    rightPts[i] = { x: px - nx * r, y: py - ny * r }
  }

  const coords: number[] = []
  for (let i = 0; i < n; i++) {
    coords.push(leftPts[i].x, leftPts[i].y)
  }

  // Round cap at end
  const endCenter = { x: offset.x + spline[n - 1].x, y: offset.y + spline[n - 1].y }
  const endNormal = normals[n - 1]
  const endAngle = Math.atan2(endNormal.y, endNormal.x)
  const endRadius = radii[n - 1]
  const capSteps = 8
  for (let s = 1; s < capSteps; s++) {
    const theta = endAngle - (Math.PI * s) / capSteps
    coords.push(endCenter.x + Math.cos(theta) * endRadius, endCenter.y + Math.sin(theta) * endRadius)
  }

  for (let i = n - 1; i >= 0; i--) {
    coords.push(rightPts[i].x, rightPts[i].y)
  }

  // Round cap at start
  const startCenter = { x: offset.x + spline[0].x, y: offset.y + spline[0].y }
  const startNormal = normals[0]
  const startAngle = Math.atan2(-startNormal.y, -startNormal.x)
  const startRadius = radii[0]
  for (let s = 1; s < capSteps; s++) {
    const theta = startAngle - (Math.PI * s) / capSteps
    coords.push(startCenter.x + Math.cos(theta) * startRadius, startCenter.y + Math.sin(theta) * startRadius)
  }

  return { kind: 'poly', coords }
}
