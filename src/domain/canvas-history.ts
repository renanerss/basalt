import { applyKanbanCommand, type KanbanCommand } from './kanban/commands'
import type { Anchor, Box, CanvasDocument, CanvasEntity, EntityId, Point, ShapeEntity, SurfaceColor, TextEntity } from './canvas'
import { frameMove, resolveFrameMembership, withFrameParent } from './frames'

export type SceneCommand =
  | { type: 'add'; entity: CanvasEntity }
  | { type: 'paste-entities'; entities: readonly CanvasEntity[] }
  | { type: 'set-connector-anchor'; id: EntityId; endpoint: 'start' | 'end'; anchor: Anchor }
  | { type: 'set-box'; id: EntityId; box: Box; resize?: boolean }
  | { type: 'set-boxes'; boxes: ReadonlyMap<EntityId, Box> }
  | { type: 'set-note-text'; id: EntityId; text: string }
  | { type: 'set-shape-text'; id: EntityId; text: string }
  | { type: 'set-surface-color'; ids: readonly EntityId[]; color: SurfaceColor }
  | { type: 'set-text-content'; id: EntityId; text: string; box: Box }
  | { type: 'set-text-style'; id: EntityId; style: Partial<Pick<TextEntity, 'color' | 'font' | 'size' | 'fontSize' | 'align' | 'opacity' | 'wrap'>>; box?: Box }
  | { type: 'reorder-layer'; id: EntityId; direction: 'back' | 'backward' | 'forward' | 'front' }
  | { type: 'reorder-layers'; ids: readonly EntityId[]; direction: 'back' | 'backward' | 'forward' | 'front' }
  | { type: 'remove'; id: EntityId }
  | { type: 'remove-many'; ids: readonly EntityId[] }
  | { type: 'edit-kanban'; id: EntityId; command: KanbanCommand }
  | { type: 'rename-kanban' | 'rename-frame'; id: EntityId; title: string }

export type EntityDelta = { id: EntityId; before: CanvasEntity | null; after: CanvasEntity | null }
export type SceneTransaction = {
  deltas: EntityDelta[]
  order?: { before: EntityId[]; after: EntityId[] }
  version?: { before: 1 | 2; after: 2 }
}
export type SceneHistory = { document: CanvasDocument; undo: SceneTransaction[]; redo: SceneTransaction[] }

export function createSceneHistory(document: CanvasDocument): SceneHistory {
  return { document, undo: [], redo: [] }
}

function withTransaction(document: CanvasDocument, transaction: SceneTransaction, direction: 'before' | 'after'): CanvasDocument {
  const entities: CanvasDocument['entities'] = Object.assign(Object.create(null), document.entities)
  for (const delta of transaction.deltas) {
    const entity = delta[direction]
    if (entity) entities[delta.id] = entity
    else delete entities[delta.id]
  }
  return {
    ...document,
    entities,
    order: transaction.order?.[direction] ?? document.order,
    version: transaction.version?.[direction] ?? document.version,
  }
}

function changesToDeltas(document: CanvasDocument, changes: Map<EntityId, CanvasEntity>): EntityDelta[] {
  return [...changes].map(([id, after]) => ({
    id,
    before: Object.hasOwn(document.entities, id) ? document.entities[id] : null,
    after,
  }))
}

function sameBox(a: Box, b: Box) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function entityNeedsV2(entity: CanvasEntity): boolean {
  if (entity.kind === 'connector') return false
  if (entity.parentId !== undefined) return true
  if (entity.kind === 'frame' || entity.kind === 'image' || entity.kind === 'stroke' || entity.kind === 'text') return true
  if (entity.kind === 'note' && entity.color !== undefined) return true
  if (entity.kind === 'shape' && (entity.color !== undefined || entity.text !== undefined)) return true
  return false
}

function upgradeVersionIfNeeded(document: CanvasDocument, deltas: readonly EntityDelta[]): SceneTransaction['version'] {
  if (document.version === 2) return undefined
  return deltas.some((delta) => delta.after !== null && entityNeedsV2(delta.after))
    ? { before: 1, after: 2 }
    : undefined
}

function reorderOrder(order: readonly EntityId[], ids: readonly EntityId[], direction: 'back' | 'backward' | 'forward' | 'front'): EntityId[] | undefined {
  const targetSet = new Set(ids.filter((id) => order.includes(id)))
  if (!targetSet.size) return undefined
  let next: EntityId[]
  if (direction === 'back') {
    next = [...order.filter((id) => targetSet.has(id)), ...order.filter((id) => !targetSet.has(id))]
  } else if (direction === 'front') {
    next = [...order.filter((id) => !targetSet.has(id)), ...order.filter((id) => targetSet.has(id))]
  } else if (direction === 'backward') {
    next = [...order]
    for (let i = 1; i < next.length; i++) {
      if (targetSet.has(next[i]) && !targetSet.has(next[i - 1])) {
        const tmp = next[i - 1]
        next[i - 1] = next[i]
        next[i] = tmp
      }
    }
  } else {
    next = [...order]
    for (let i = next.length - 2; i >= 0; i--) {
      if (targetSet.has(next[i]) && !targetSet.has(next[i + 1])) {
        const tmp = next[i + 1]
        next[i + 1] = next[i]
        next[i] = tmp
      }
    }
  }
  return next.every((id, index) => id === order[index]) ? undefined : next
}

function removeEntitiesTransaction(document: CanvasDocument, ids: readonly EntityId[]): SceneTransaction | undefined {
  const removed = new Set<EntityId>()
  for (const id of ids) {
    if (Object.hasOwn(document.entities, id)) removed.add(id)
  }
  if (!removed.size) return undefined
  for (const candidate of Object.values(document.entities)) {
    if (candidate.kind === 'connector' && (removed.has(candidate.start.itemId) || removed.has(candidate.end.itemId))) {
      removed.add(candidate.id)
    }
  }
  const detached = new Map<EntityId, CanvasEntity>()
  for (const item of Object.values(document.entities)) {
    if (removed.has(item.id) || item.kind === 'connector' || !item.parentId || !removed.has(item.parentId)) continue
    let ancestor: EntityId | undefined = item.parentId
    while (ancestor && removed.has(ancestor)) {
      const parentEntity: CanvasEntity | undefined = document.entities[ancestor]
      ancestor = parentEntity && parentEntity.kind !== 'connector' ? parentEntity.parentId : undefined
    }
    detached.set(item.id, withFrameParent(item, ancestor))
  }
  return {
    deltas: [
      ...[...removed].map((key) => ({ id: key, before: document.entities[key], after: null })),
      ...changesToDeltas(document, detached),
    ],
    order: { before: document.order, after: document.order.filter((key) => !removed.has(key)) },
  }
}

export function buildPastePayload(
  document: CanvasDocument,
  selectedIds: ReadonlySet<EntityId>,
  offset: Point = { x: 24, y: 24 },
  makeId: () => EntityId = () => crypto.randomUUID(),
): CanvasEntity[] {
  if (!selectedIds.size) return []
  const included = new Set<EntityId>()
  const selectedFrames = new Set<EntityId>()
  for (const id of selectedIds) {
    const entity = document.entities[id]
    if (!entity || entity.kind === 'connector') continue
    included.add(id)
    if (entity.kind === 'frame') selectedFrames.add(id)
  }
  if (selectedFrames.size) {
    for (const entity of Object.values(document.entities)) {
      if (entity.kind === 'frame' && entity.parentId && selectedFrames.has(entity.parentId)) {
        selectedFrames.add(entity.id)
        included.add(entity.id)
      }
    }
    for (const entity of Object.values(document.entities)) {
      if (entity.kind !== 'connector' && entity.parentId && selectedFrames.has(entity.parentId)) {
        included.add(entity.id)
      }
    }
  }
  for (const entity of Object.values(document.entities)) {
    if (entity.kind === 'connector' && included.has(entity.start.itemId) && included.has(entity.end.itemId)) {
      included.add(entity.id)
    }
  }
  const orderedIds = document.order.filter((id) => included.has(id))
  const idMap = new Map<EntityId, EntityId>()
  for (const id of orderedIds) idMap.set(id, makeId())

  const clones: CanvasEntity[] = []
  for (const oldId of orderedIds) {
    const entity = document.entities[oldId]
    const id = idMap.get(oldId)!
    if (entity.kind === 'connector') {
      clones.push({
        id,
        kind: 'connector',
        start: { ...entity.start, itemId: idMap.get(entity.start.itemId)! },
        end: { ...entity.end, itemId: idMap.get(entity.end.itemId)! },
      })
      continue
    }
    const box: Box = {
      ...entity.box,
      x: entity.box.x + offset.x,
      y: entity.box.y + offset.y,
    }
    const mappedParent = entity.parentId ? idMap.get(entity.parentId) : undefined
    const { parentId: _oldParent, ...withoutParent } = entity
    const base = mappedParent ? { ...withoutParent, id, box, parentId: mappedParent } : { ...withoutParent, id, box }
    if (base.kind === 'kanban') {
      clones.push({
        ...base,
        content: {
          columnIds: [...base.content.columnIds],
          columns: Object.fromEntries(Object.entries(base.content.columns).map(([k, col]) => [k, { ...col, cardIds: [...col.cardIds] }])),
          cards: Object.fromEntries(Object.entries(base.content.cards).map(([k, card]) => [k, { ...card }])),
        },
      })
    } else if (base.kind === 'stroke') {
      clones.push({ ...base, points: base.points.map((pt) => ({ ...pt })) })
    } else {
      clones.push(base)
    }
  }
  return clones
}

function createTransaction(document: CanvasDocument, command: SceneCommand): SceneTransaction | undefined {
  if (command.type === 'add') {
    const entity = command.entity
    if (!entity.id || Object.hasOwn(document.entities, entity.id)) return
    if (entity.kind === 'connector') {
      if (entity.start.itemId === entity.end.itemId) return
      for (const { itemId } of [entity.start, entity.end]) {
        const target = document.entities[itemId]
        if (target?.kind !== 'note' && target?.kind !== 'shape' && target?.kind !== 'text') return
      }
    }
    const changes = new Map([[entity.id, entity]])
    if (entity.kind !== 'connector') resolveFrameMembership(document, changes, entity.id, entity.kind === 'frame')
    const deltas = changesToDeltas(document, changes)
    return {
      deltas,
      version: upgradeVersionIfNeeded(document, deltas),
      order: { before: document.order, after: [...document.order, entity.id] },
    }
  }

  if (command.type === 'paste-entities') {
    if (!command.entities.length) return
    const batchIds = new Set<EntityId>()
    for (const entity of command.entities) {
      if (!entity.id || Object.hasOwn(document.entities, entity.id) || batchIds.has(entity.id)) return
      batchIds.add(entity.id)
    }
    let workingDoc: CanvasDocument = document
    const finalEntities = new Map<EntityId, CanvasEntity>()
    const appendedOrder: EntityId[] = []
    for (const entity of command.entities) {
      if (entity.kind === 'connector') {
        const startTarget = finalEntities.get(entity.start.itemId) ?? workingDoc.entities[entity.start.itemId]
        const endTarget = finalEntities.get(entity.end.itemId) ?? workingDoc.entities[entity.end.itemId]
        if (
          entity.start.itemId === entity.end.itemId ||
          (startTarget?.kind !== 'note' && startTarget?.kind !== 'shape' && startTarget?.kind !== 'text') ||
          (endTarget?.kind !== 'note' && endTarget?.kind !== 'shape' && endTarget?.kind !== 'text')
        ) continue
        finalEntities.set(entity.id, entity)
        appendedOrder.push(entity.id)
        workingDoc = {
          ...workingDoc,
          entities: Object.assign(Object.create(null), workingDoc.entities, { [entity.id]: entity }),
          order: [...workingDoc.order, entity.id],
        }
        continue
      }
      const stepChanges = new Map<EntityId, CanvasEntity>([[entity.id, entity]])
      if (!entity.parentId) {
        resolveFrameMembership(workingDoc, stepChanges, entity.id, false)
      }
      for (const [changedId, changedEntity] of stepChanges) {
        finalEntities.set(changedId, changedEntity)
      }
      appendedOrder.push(entity.id)
      const nextEntities = Object.assign(Object.create(null), workingDoc.entities)
      for (const [changedId, changedEntity] of stepChanges) nextEntities[changedId] = changedEntity
      workingDoc = { ...workingDoc, version: 2, entities: nextEntities, order: [...workingDoc.order, entity.id] }
    }
    if (!finalEntities.size) return
    const deltas = changesToDeltas(document, finalEntities)
    return {
      deltas,
      version: upgradeVersionIfNeeded(document, deltas),
      order: { before: document.order, after: [...document.order, ...appendedOrder] },
    }
  }

  if (command.type === 'set-boxes') {
    const changes = new Map<EntityId, CanvasEntity>()
    for (const [key, box] of command.boxes) {
      const item = Object.hasOwn(document.entities, key) ? document.entities[key] : undefined
      if (!item || item.kind === 'connector' || sameBox(item.box, box)) continue
      if (item.kind === 'stroke' && (item.box.width !== box.width || item.box.height !== box.height)) continue
      changes.set(key, { ...item, box })
    }
    if (!changes.size) return
    const movedIds = [...changes.keys()]
    for (const movedId of movedIds) {
      const item = changes.get(movedId)
      if (!item || item.kind === 'connector') continue
      if (item.parentId && changes.has(item.parentId)) continue
      resolveFrameMembership(document, changes, movedId, false)
    }
    const deltas = changesToDeltas(document, changes)
    return { deltas, version: upgradeVersionIfNeeded(document, deltas) }
  }

  if (command.type === 'set-surface-color') {
    const changes = new Map<EntityId, CanvasEntity>()
    for (const targetId of command.ids) {
      const item = Object.hasOwn(document.entities, targetId) ? document.entities[targetId] : undefined
      if (!item || (item.kind !== 'note' && item.kind !== 'shape')) continue
      const defaultColor: SurfaceColor = item.kind === 'note' ? 'amber' : item.shape === 'rectangle' ? 'teal' : 'slate'
      const currentColor = item.color ?? defaultColor
      if (currentColor === command.color && item.color === undefined) continue
      if (item.color === command.color) continue
      if (command.color === defaultColor) {
        const { color: _removed, ...rest } = item
        changes.set(targetId, rest)
      } else {
        changes.set(targetId, { ...item, color: command.color })
      }
    }
    if (!changes.size) return
    const deltas = changesToDeltas(document, changes)
    return { deltas, version: upgradeVersionIfNeeded(document, deltas) }
  }

  if (command.type === 'reorder-layers') {
    const nextOrder = reorderOrder(document.order, command.ids, command.direction)
    if (!nextOrder) return
    return { deltas: [], order: { before: document.order, after: nextOrder } }
  }

  if (command.type === 'remove-many') {
    return removeEntitiesTransaction(document, command.ids)
  }

  const { id } = command
  const entity = Object.hasOwn(document.entities, id) ? document.entities[id] : undefined
  if (!entity) return
  switch (command.type) {
    case 'set-connector-anchor': {
      if (entity.kind !== 'connector') return
      const { endpoint, anchor } = command
      const previous = entity[endpoint]
      const opposite = entity[endpoint === 'start' ? 'end' : 'start']
      const target = document.entities[anchor.itemId]
      if (
        (target?.kind !== 'shape' && target?.kind !== 'note' && target?.kind !== 'text') ||
        opposite.itemId === anchor.itemId ||
        (previous.itemId === anchor.itemId && previous.side === anchor.side)
      ) return
      return { deltas: [{ id, before: entity, after: { ...entity, [endpoint]: anchor } }] }
    }
    case 'set-box': {
      if (entity.kind === 'connector' || sameBox(entity.box, command.box)) return
      const resize = command.resize || entity.box.width !== command.box.width || entity.box.height !== command.box.height
      if (entity.kind === 'stroke' && resize) return
      const boxes = entity.kind === 'frame' && !resize ? frameMove(document, id, command.box) : new Map([[id, command.box]])
      const changes = new Map<EntityId, CanvasEntity>()
      for (const [key, box] of boxes) {
        const item = document.entities[key]
        if (item.kind !== 'connector') changes.set(key, { ...item, box })
      }
      resolveFrameMembership(document, changes, id, entity.kind === 'frame' && resize)
      const deltas = changesToDeltas(document, changes)
      return { deltas, version: upgradeVersionIfNeeded(document, deltas) }
    }
    case 'set-note-text':
      if (entity.kind !== 'note' || entity.text === command.text) return
      return { deltas: [{ id, before: entity, after: { ...entity, text: command.text } }] }
    case 'set-shape-text': {
      if (entity.kind !== 'shape') return
      const currentText = entity.text ?? ''
      if (currentText === command.text) return
      let after: ShapeEntity
      if (!command.text) {
        const { text: _removed, ...rest } = entity
        after = rest
      } else {
        after = { ...entity, text: command.text }
      }
      const deltas: EntityDelta[] = [{ id, before: entity, after }]
      return { deltas, version: upgradeVersionIfNeeded(document, deltas) }
    }
    case 'set-text-content':
      if (entity.kind !== 'text' || (entity.text === command.text && sameBox(entity.box, command.box))) return
      return { deltas: [{ id, before: entity, after: { ...entity, text: command.text, box: command.box } }] }
    case 'set-text-style': {
      if (entity.kind !== 'text') return
      const next: TextEntity = { ...entity, ...command.style, box: command.box ?? entity.box }
      const changed = (['color', 'font', 'size', 'fontSize', 'align', 'opacity', 'wrap'] as const)
        .some((key) => next[key] !== entity[key]) || !sameBox(next.box, entity.box)
      if (!changed) return
      return { deltas: [{ id, before: entity, after: next }] }
    }
    case 'reorder-layer': {
      const nextOrder = reorderOrder(document.order, [id], command.direction)
      if (!nextOrder) return
      return { deltas: [], order: { before: document.order, after: nextOrder } }
    }
    case 'edit-kanban': {
      if (entity.kind !== 'kanban') return
      const content = applyKanbanCommand(entity.content, command.command)
      if (content === entity.content) return
      return { deltas: [{ id, before: entity, after: { ...entity, content } }] }
    }
    case 'rename-kanban':
    case 'rename-frame': {
      const title = command.title.trim()
      const kind = command.type === 'rename-frame' ? 'frame' : 'kanban'
      if (entity.kind !== kind || !title || entity.title === title) return
      return { deltas: [{ id, before: entity, after: { ...entity, title } }] }
    }
    case 'remove':
      return removeEntitiesTransaction(document, [id])
  }
}

export function commitScene(state: SceneHistory, command: SceneCommand): SceneHistory {
  const transaction = createTransaction(state.document, command)
  if (!transaction) return state
  return {
    document: withTransaction(state.document, transaction, 'after'),
    undo: [...state.undo.slice(-199), transaction],
    redo: [],
  }
}

export function undoScene(state: SceneHistory): SceneHistory {
  const transaction = state.undo.at(-1)
  if (!transaction) return state
  return {
    document: withTransaction(state.document, transaction, 'before'),
    undo: state.undo.slice(0, -1),
    redo: [...state.redo, transaction],
  }
}

export function redoScene(state: SceneHistory): SceneHistory {
  const transaction = state.redo.at(-1)
  if (!transaction) return state
  return {
    document: withTransaction(state.document, transaction, 'after'),
    undo: [...state.undo, transaction],
    redo: state.redo.slice(0, -1),
  }
}
