import RBush from 'rbush'
import type { Box, CanvasDocument, ConnectorEntity, EntityId } from '../domain/canvas'
import { deriveConnector } from './connector-geometry'

type Entry = { id: EntityId; minX: number; minY: number; maxX: number; maxY: number }

export interface SpatialIndex {
  query(bounds: Box, preview?: ReadonlyMap<EntityId, Box>): EntityId[]
  affected(ids: Iterable<EntityId>): Set<EntityId>
  update(next: CanvasDocument, changedIds: readonly EntityId[]): void
}

function limits(box: Box) {
  return { minX: box.x, minY: box.y, maxX: box.x + box.width, maxY: box.y + box.height }
}

function entryFor(document: CanvasDocument, id: EntityId, preview?: ReadonlyMap<EntityId, Box>): Entry | undefined {
  const entity = document.entities[id]
  if (!entity) return
  if (entity.kind !== 'connector') return { id, ...limits(preview?.get(id) ?? entity.box) }
  const geometry = deriveConnector(document, entity, preview)
  if (!geometry) return
  const { start, end } = geometry
  return { id, minX: Math.min(start.x, end.x) - 12, minY: Math.min(start.y, end.y) - 12,
    maxX: Math.max(start.x, end.x) + 12, maxY: Math.max(start.y, end.y) + 12 }
}

export function createSpatialIndex(initial: CanvasDocument): SpatialIndex {
  let document = initial
  let rank = new Map(document.order.map((id, index) => [id, index]))
  const tree = new RBush<Entry>()
  const entries = new Map<EntityId, Entry>()
  const links = new Map<EntityId, Set<EntityId>>()

  function relate(connector: ConnectorEntity, add: boolean) {
    for (const { itemId } of [connector.start, connector.end]) {
      const connected = links.get(itemId)
      if (add) {
        if (connected) connected.add(connector.id)
        else links.set(itemId, new Set([connector.id]))
      } else {
        connected?.delete(connector.id)
        if (connected?.size === 0) links.delete(itemId)
      }
    }
  }

  function affected(ids: Iterable<EntityId>) {
    const result = new Set<EntityId>()
    for (const id of ids) {
      result.add(id)
      for (const link of links.get(id) ?? []) result.add(link)
    }
    return result
  }

  for (const id of document.order) {
    const entity = document.entities[id]
    if (entity.kind === 'connector') relate(entity, true)
    const entry = entryFor(document, id)
    if (entry) entries.set(id, entry)
  }
  tree.load([...entries.values()])

  return {
    affected,
    query(box, preview) {
      const bounds = limits(box)
      const visible = tree.search(bounds)
      if (preview?.size) {
        const transient = affected(preview.keys())
        const results = visible.filter(({ id }) => !transient.has(id))
        for (const id of transient) {
          const entry = entryFor(document, id, preview)
          if (entry && entry.minX <= bounds.maxX && entry.maxX >= bounds.minX &&
              entry.minY <= bounds.maxY && entry.maxY >= bounds.minY) results.push(entry)
        }
        return results.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!).map(({ id }) => id)
      }
      return visible.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!).map(({ id }) => id)
    },
    update(next, changedIds) {
      const dirty = affected(changedIds)
      for (const id of changedIds) {
        const old = document.entities[id]
        if (old?.kind === 'connector') relate(old, false)
        const changed = next.entities[id]
        if (changed?.kind === 'connector') relate(changed, true)
      }
      if (next.order !== document.order) rank = new Map(next.order.map((id, index) => [id, index]))
      document = next
      for (const id of dirty) {
        const previous = entries.get(id)
        if (previous) tree.remove(previous)
        const entry = entryFor(document, id)
        if (entry) {
          entries.set(id, entry)
          tree.insert(entry)
        } else entries.delete(id)
      }
    },
  }
}
