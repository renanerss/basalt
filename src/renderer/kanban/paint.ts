import type { Box, KanbanEntity } from '../../domain/canvas'
import { fonts, fontStack, lightColors, radii, type ThemeColors } from '../theme/tokens'
import { layoutKanban, type KanbanViewport } from './layout'

const bodyFont = fontStack(fonts.body)
const displayFont = fontStack(fonts.display)

export function paintKanban(
  entity: KanbanEntity,
  viewport: KanbanViewport,
  surface: HTMLCanvasElement,
  theme: ThemeColors = lightColors,
  targetResolution = 1.5,
) {
  const columnDots = [theme.kanbanDotBlue, theme.kanbanDotOchre, theme.kanbanDotSage, theme.kanbanDotRose]
  const { width, height } = entity.box
  const resolution = Math.min(Math.max(1.5, targetResolution), 3, 2048 / Math.max(width, height))
  surface.width = Math.max(1, Math.ceil(width * resolution))
  surface.height = Math.max(1, Math.ceil(height * resolution))
  const ctx = surface.getContext('2d')!
  ctx.scale(surface.width / width, surface.height / height)
  ctx.textBaseline = 'middle'
  const layout = layoutKanban(entity, viewport)

  function rounded(box: Box, radius: number, fill: string, border?: string) {
    if (box.width <= 0 || box.height <= 0) return
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.width, box.height, radius)
    ctx.fillStyle = fill
    ctx.fill()
    if (border) { ctx.strokeStyle = border; ctx.stroke() }
  }

  function clip(box: Box) {
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.width, box.height)
    ctx.clip()
  }

  function text(value: string, x: number, y: number, max: number, font: string, fill: string, family = bodyFont) {
    if (max <= 0 || !value) return
    ctx.font = font + ' ' + family
    ctx.fillStyle = fill
    const line = value.replace(/\s+/g, ' ').trim()
    if (ctx.measureText(line).width <= max) {
      ctx.fillText(line, x, y)
      return
    }
    const ellipsis = '…'
    const letters = Array.from(line)
    let low = 0, high = letters.length
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (ctx.measureText(letters.slice(0, mid).join('') + ellipsis).width <= max) low = mid
      else high = mid - 1
    }
    ctx.fillText(letters.slice(0, low).join('') + ellipsis, x, y)
  }

  rounded({ x: 0, y: 0, width, height }, radii.kanban, theme.kanbanBoard, theme.line)
  text(entity.title, 12, layout.header.height / 2 + 2, width - 96, '700 17px', theme.text, displayFont)
  ctx.save()
  clip(layout.clip)
  for (const column of layout.columns) {
    const data = entity.content.columns[column.id]
    const index = entity.content.columnIds.indexOf(column.id)
    rounded(column.box, radii.lane, theme.kanbanLane, theme.line)
    const { x, y, width: headerWidth } = column.header
    ctx.fillStyle = columnDots[index % columnDots.length]
    ctx.beginPath()
    ctx.arc(x + 12.5, y + 18, 3.5, 0, 2 * Math.PI)
    ctx.fill()
    const count = String(data.cardIds.length)
    ctx.font = '500 12px ' + bodyFont
    const countWidth = ctx.measureText(count).width
    text(data.title, x + 22, y + 18, headerWidth - 65 - countWidth, '700 14px', theme.text)
    text(count, x + headerWidth - 40 - countWidth, y + 18, countWidth + 1, '500 12px', theme.muted)
    ctx.save()
    clip(column.clip)
    for (const card of column.cards) {
      const info = entity.content.cards[card.id]
      if (!info) continue
      rounded(card.box, radii.card, theme.kanbanCard, theme.line)
      text(info.title, card.box.x + 33, card.box.y + (info.description ? 23 : 32),
        card.box.width - 40, '600 14px', theme.text)
      text(info.description, card.box.x + 33, card.box.y + 42, card.box.width - 40, '500 12px', theme.muted)
    }
    ctx.restore()
  }
  ctx.restore()
}
