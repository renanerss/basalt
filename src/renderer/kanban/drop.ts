import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Point } from '../../domain/canvas'

export type DropColumn = {
  id: string; left: number; right: number; top: number; bottom: number
  cards: readonly { id: string; midY: number }[]
}
export type DropTarget = { columnId: string; index: number }

export function projectDrop(pointer: Point, columns: readonly DropColumn[], activeCardId: string): DropTarget | null {
  const column = columns.find(({ left, right, top, bottom }) =>
    pointer.x >= left && pointer.x < right && pointer.y >= top && pointer.y < bottom,
  )
  if (!column) return null
  let index = 0
  for (const { id, midY } of column.cards) {
    if (id === activeCardId) continue
    if (pointer.y < midY) break
    index += 1
  }
  return { columnId: column.id, index }
}

type Drag = {
  pointerId: number
  card: HTMLElement
  root: HTMLElement
  start: Point
  position: Point
  started: boolean
  frame: number
  geometry?: {
    zone: HTMLElement
    top: number
    height: number
    scrollTop: number
    cards: { id: string; top: number; bottom: number; midY: number }[]
  }
}

const EDGE = 42
const MAX_STEP = 16

function edgeScroll(position: number, low: number, high: number): number {
  const margin = Math.min(EDGE, (high - low) / 3)
  if (position < low || position > high || margin <= 0) return 0
  if (position < low + margin) return -Math.ceil(MAX_STEP * (1 - (position - low) / margin))
  if (position > high - margin) return Math.ceil(MAX_STEP * (1 - (high - position) / margin))
  return 0
}

export function useCardDrag(onDrop: (cardId: string, target: DropTarget) => void, onDragStart?: () => void) {
  const active = useRef<Drag | null>(null)
  const marker = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)

  function update(drag: Drag, autoScroll: boolean): DropTarget | null {
    const { x, y } = drag.position
    const rootBounds = drag.root.getBoundingClientRect()
    const inBoard = x >= rootBounds.left && x < rootBounds.right && y >= rootBounds.top && y < rootBounds.bottom
    if (ghost.current) {
      ghost.current.hidden = false
      ghost.current.style.transform = 'translate3d(' + (x + 14) + 'px,' + (y + 11) + 'px,0)'
    }
    if (marker.current) marker.current.hidden = true
    if (!inBoard) return null

    if (autoScroll) drag.root.scrollLeft += edgeScroll(x, rootBounds.left, rootBounds.right)
    const zone = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-column-scroll]')
    const column = zone?.closest<HTMLElement>('[data-column-id]')
    if (!zone || !drag.root.contains(zone) || !column?.dataset.columnId) return null

    const rect = zone.getBoundingClientRect()
    if (autoScroll) zone.scrollTop += edgeScroll(y, rect.top, rect.bottom)
    if (drag.geometry?.zone !== zone || drag.geometry.scrollTop !== zone.scrollTop ||
        drag.geometry.top !== rect.top || drag.geometry.height !== rect.height) {
      const cards = Array.from(zone.querySelectorAll<HTMLElement>('[data-card-id]'), (node) => {
        const { top, bottom } = node.getBoundingClientRect()
        return { id: node.dataset.cardId!, top, bottom, midY: (top + bottom) / 2 }
      })
      drag.geometry = { zone, top: rect.top, height: rect.height, scrollTop: zone.scrollTop, cards }
    }
    const { cards } = drag.geometry
    const cardId = drag.card.dataset.cardId!
    const target = projectDrop({ x, y }, [{
      id: column.dataset.columnId, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, cards,
    }], cardId)
    if (!target || !marker.current) return target

    const others = cards.filter((card) => card.id !== cardId)
    const insertY = others[target.index]?.top ?? (others.at(-1)?.bottom ?? rect.top) + 4
    const markerY = Math.max(rect.top + 2, Math.min(rect.bottom - 2, insertY - 3))
    marker.current.hidden = false
    marker.current.style.transform = 'translate3d(' + (rect.left + 9) + 'px,' + markerY + 'px,0)'
    marker.current.style.width = (rect.width - 18) + 'px'
    return target
  }

  function end() {
    const drag = active.current
    if (!drag) return
    active.current = null
    cancelAnimationFrame(drag.frame)
    drag.card.removeAttribute('data-dragging')
    if (marker.current) marker.current.hidden = true
    if (ghost.current) ghost.current.hidden = true
    if (drag.root.hasPointerCapture(drag.pointerId)) drag.root.releasePointerCapture(drag.pointerId)
  }

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && active.current) {
        event.preventDefault()
        event.stopImmediatePropagation()
        end()
      }
    }
    window.addEventListener('blur', end)
    window.addEventListener('keydown', onEscape, true)
    return () => {
      window.removeEventListener('blur', end)
      window.removeEventListener('keydown', onEscape, true)
      end()
    }
  }, [])

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || !event.isPrimary || active.current || !(event.target instanceof Element)) return
    const handle = event.target.closest('[data-drag-handle]')
    const card = handle?.closest<HTMLElement>('[data-card-id]')
    if (!card) return
    const root = event.currentTarget
    onDragStart?.()
    root.setPointerCapture(event.pointerId)
    const start = { x: event.clientX, y: event.clientY }
    active.current = { pointerId: event.pointerId, card, root, start, position: start, started: false, frame: 0 }
    event.preventDefault()
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const drag = active.current
    if (!drag || drag.pointerId !== event.pointerId) return
    drag.position = { x: event.clientX, y: event.clientY }
    if (drag.started || Math.hypot(drag.position.x - drag.start.x, drag.position.y - drag.start.y) < 4) return
    drag.started = true
    onDragStart?.()
    drag.card.setAttribute('data-dragging', '')
    if (ghost.current) ghost.current.textContent = drag.card.querySelector('.card-title')?.textContent ?? ''
    const tick = () => {
      if (active.current !== drag) return
      update(drag, true)
      drag.frame = requestAnimationFrame(tick)
    }
    drag.frame = requestAnimationFrame(tick)
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const drag = active.current
    if (!drag || drag.pointerId !== event.pointerId) return
    drag.position = { x: event.clientX, y: event.clientY }
    const target = drag.started ? update(drag, false) : null
    end()
    if (target) onDrop(drag.card.dataset.cardId!, target)
  }

  function cancelPointer(event: ReactPointerEvent<HTMLElement>) {
    if (active.current?.pointerId === event.pointerId) end()
  }

  return {
    marker, ghost, handlers: {
      onPointerDown, onPointerMove, onPointerUp,
      onPointerCancel: cancelPointer, onLostPointerCapture: cancelPointer,
    },
  }
}
