import type { Box, BoxEntity, CanvasDocument, CanvasEntity, EntityId, FrameEntity } from './canvas'

function contains(outer: Box, inner: Box) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

function intersects(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

export function frameMove(document: CanvasDocument, id: EntityId, box: Box): Map<EntityId, Box> {
  const frame = document.entities[id]
  const boxes = new Map([[id, box]])
  if (frame?.kind !== 'frame') return boxes
  const dx = box.x - frame.box.x
  const dy = box.y - frame.box.y
  const descendants = new Set([id])
  for (const entity of Object.values(document.entities)) {
    if (entity.kind === 'frame' && entity.parentId === id) descendants.add(entity.id)
  }
  for (const entity of Object.values(document.entities)) {
    if (entity.kind === 'connector' || !entity.parentId || !descendants.has(entity.parentId)) continue
    boxes.set(entity.id, { ...entity.box, x: entity.box.x + dx, y: entity.box.y + dy })
  }
  return boxes
}

export function computeGroupMove(
  document: CanvasDocument, ids: Iterable<EntityId>, dx: number, dy: number,
): Map<EntityId, Box> {
  const boxes = new Map<EntityId, Box>()
  const movingFrames = new Set<EntityId>()
  const targets = new Set<EntityId>()
  for (const id of ids) {
    const entity = document.entities[id]
    if (!entity || entity.kind === 'connector') continue
    targets.add(id)
    if (entity.kind === 'frame') movingFrames.add(id)
  }
  if (movingFrames.size) {
    for (const entity of Object.values(document.entities)) {
      if (entity.kind === 'frame' && entity.parentId && movingFrames.has(entity.parentId)) {
        movingFrames.add(entity.id)
        targets.add(entity.id)
      }
    }
    for (const entity of Object.values(document.entities)) {
      if (entity.kind !== 'connector' && entity.parentId && movingFrames.has(entity.parentId)) {
        targets.add(entity.id)
      }
    }
  }
  for (const id of targets) {
    const entity = document.entities[id]
    if (entity && entity.kind !== 'connector') {
      boxes.set(id, { ...entity.box, x: entity.box.x + dx, y: entity.box.y + dy })
    }
  }
  return boxes
}

export function withFrameParent(entity: BoxEntity, parentId?: EntityId): BoxEntity {
  const { parentId: previous, ...rest } = entity
  if (previous === parentId) return entity
  return parentId === undefined ? rest : { ...rest, parentId }
}

export function resolveFrameMembership(
  document: CanvasDocument, changes: Map<EntityId, CanvasEntity>, id: EntityId, captureContents: boolean,
) {
  if (document.version === 1 && changes.get(id)?.kind !== 'frame') return
  const order = Object.hasOwn(document.entities, id) ? document.order : [...document.order, id]
  const get = (key: EntityId) => changes.get(key) ?? document.entities[key]
  const frames = order.filter((key) => get(key).kind === 'frame').reverse()
  if (!frames.length) return

  function update(entity: BoxEntity) {
    const current = entity.parentId ? get(entity.parentId) as FrameEntity : undefined
    const hasChildFrame = entity.kind === 'frame' && frames.some((key) => (get(key) as FrameEntity).parentId === entity.id)
    const eligible = (frame: FrameEntity) => frame.id !== entity.id &&
      (entity.kind !== 'frame' || (!frame.parentId && !hasChildFrame && !contains(entity.box, frame.box)))
    if (current && eligible(current) && !contains(current.box, entity.box) && intersects(current.box, entity.box)) return
    const candidates = frames.map((key) => get(key) as FrameEntity)
      .filter((frame) => eligible(frame) && contains(frame.box, entity.box))
    const inner = candidates.filter((frame) => frame.parentId)
    const preferred = inner.length ? inner : candidates
    const parent = preferred.find((frame) => frame.id === entity.parentId) ?? preferred[0]
    const updated = withFrameParent(entity, parent?.id)
    if (updated !== entity) changes.set(entity.id, updated)
  }

  const changed = get(id)
  if (changed.kind === 'connector') return
  update(changed)
  if (!captureContents || changed.kind !== 'frame') return
  // Resolve frame depth before assigning the objects inside them.
  const others = order.filter((key) => key !== id).map(get)
  for (const entity of others) {
    if (entity.kind === 'frame' && (entity.parentId === id || contains(changed.box, entity.box))) update(entity)
  }
  for (const entity of others) {
    if (entity.kind !== 'connector' && entity.kind !== 'frame' &&
      (entity.parentId === id || contains(changed.box, entity.box))) update(entity)
  }
}
