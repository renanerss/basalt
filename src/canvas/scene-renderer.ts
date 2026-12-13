import 'pixi.js/unsafe-eval'
import { Container, Graphics, Sprite, Text, Texture, TilingSprite, WebGLRenderer } from 'pixi.js'
import type {
  Box,
  CanvasDocument,
  CanvasEntity,
  EntityId,
  FrameEntity,
  ImageEntity,
  KanbanEntity,
  NoteEntity,
  Point,
  ShapeEntity,
  StrokeEntity,
  TextEntity,
} from '../domain/canvas'
import { imageSource } from '../renderer/canvas-image'
import { buildStrokeOutline } from './stroke'
import { screenToWorld, worldToScreen, type Camera, type Viewport } from './camera'
import { deriveConnector } from './connector-geometry'
import { initialKanbanViewport, KANBAN_DETAIL_ZOOM, type KanbanViewport } from '../renderer/kanban/layout'
import type { ConnectorGuide } from '../renderer/connector-gesture'
import { paintKanban } from '../renderer/kanban/paint'
import {
  DEFAULT_INK_BY_THEME,
  fonts,
  fontStack,
  getThemeColors,
  radii,
  resolveSurfaceStyle,
  type ThemeMode,
} from '../renderer/theme/tokens'
import { createSpatialIndex, type SpatialIndex } from './spatial-index'

export type DrawingPreview =
  | StrokeEntity
  | FrameEntity
  | NoteEntity
  | ShapeEntity
  | { kind: 'marquee'; box: Box }

export interface SceneRenderer {
  setViewport(view: Viewport, dpr: number): void
  setCamera(camera: Camera): void
  setScene(document: CanvasDocument, changedIds?: readonly EntityId[]): void
  setPreview(preview: ReadonlyMap<EntityId, Box>): void
  setInteracting(interacting: boolean): void
  setKanbanViewport(id: EntityId, viewport: KanbanViewport): void
  setConnectorGuide(guide?: ConnectorGuide): void
  setSelectedConnector(id?: EntityId): void
  setEditingEntity(id?: EntityId): void
  setDrawing(drawing?: DrawingPreview): void
  setTheme(mode: ThemeMode): void
  dispose(): void
}

function gridTexture(gridColor: string) {
  const canvas = window.document.createElement('canvas')
  canvas.width = canvas.height = 24
  const context = canvas.getContext('2d')!
  context.fillStyle = gridColor
  context.fillRect(0, 0, 1.5, 1.5)
  return Texture.from(canvas)
}

function contains(outer: Box, inner: Box) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height
}

function drawBodyPath(graphics: Graphics, entity: Exclude<CanvasEntity, { kind: 'connector' }>, box: Box, detailed: boolean) {
  const { x, y, width, height } = box
  if (detailed && entity.kind === 'shape' && entity.shape === 'ellipse') {
    graphics.ellipse(x + width / 2, y + height / 2, width / 2, height / 2)
  } else if (detailed && (entity.kind === 'note' || (entity.kind === 'shape' && entity.shape === 'rectangle'))) {
    graphics.roundRect(x, y, width, height, Math.min(8, width / 2, height / 2))
  } else {
    graphics.rect(x, y, width, height)
  }
}

function drawArrow(graphics: Graphics, start: Point, end: Point, head: number) {
  graphics.moveTo(start.x, start.y).lineTo(end.x, end.y)
  const dx = end.x - start.x, dy = end.y - start.y
  const distance = Math.hypot(dx, dy)
  if (!head || distance < 1) return
  const ux = dx / distance, uy = dy / distance
  const length = Math.min(head, distance / 2)
  const left = { x: end.x - length * (ux - uy * 0.48), y: end.y - length * (uy + ux * 0.48) }
  const right = { x: end.x - length * (ux + uy * 0.48), y: end.y - length * (uy - ux * 0.48) }
  graphics.moveTo(left.x, left.y).lineTo(end.x, end.y).lineTo(right.x, right.y)
}

function resolveInkColor(color: string, mode: ThemeMode) {
  const lower = color.toLowerCase()
  if (lower === DEFAULT_INK_BY_THEME.light || lower === DEFAULT_INK_BY_THEME.dark) {
    return DEFAULT_INK_BY_THEME[mode]
  }
  return color
}

function drawStroke(graphics: Graphics, entity: StrokeEntity, box: Box, mode: ThemeMode) {
  const color = Number.parseInt(resolveInkColor(entity.color, mode).slice(1), 16)
  const outline = buildStrokeOutline(entity.points, entity.width, { x: box.x, y: box.y })
  if (outline.kind === 'circle') {
    graphics.circle(outline.x, outline.y, outline.r).fill(color)
  } else {
    graphics.poly(outline.coords).fill(color)
  }
}

function drawFrame(graphics: Graphics, box: Box, frameColor: string, borderColor: string) {
  graphics.roundRect(box.x, box.y, box.width, box.height, Math.min(radii.control, box.width / 2, box.height / 2))
    .fill(frameColor).stroke({ color: borderColor, width: 1.5 })
}

function surfaceForEntity(
  entity: Exclude<CanvasEntity, { kind: 'connector' }>,
  themeMode: ThemeMode,
  theme: ReturnType<typeof getThemeColors>,
): { fill: string; border?: string } {
  if (entity.kind === 'note') {
    const style = resolveSurfaceStyle('note', entity.color, themeMode)
    return { fill: style.fill, border: style.border }
  }
  if (entity.kind === 'shape') {
    const style = resolveSurfaceStyle(entity.shape, entity.color, themeMode)
    return { fill: style.fill, border: style.border }
  }
  return { fill: theme.kanbanBoard }
}

export async function createSceneRenderer(canvas: HTMLCanvasElement, initialTheme: ThemeMode = 'light'): Promise<SceneRenderer> {
  let themeMode: ThemeMode = initialTheme
  let theme = getThemeColors(themeMode)
  const renderer = new WebGLRenderer<HTMLCanvasElement>()
  await renderer.init({ canvas, background: theme.paper, antialias: true, eventMode: 'none' })
  const stage = new Container()
  let texture = gridTexture(theme.grid)
  const grid = new TilingSprite({ texture })
  const world = new Container()
  const drawingOverlay = new Graphics()
  const connectorOverlay = new Graphics()
  stage.addChild(grid, world, drawingOverlay, connectorOverlay)
  let drawing: DrawingPreview | undefined
  let paintedDrawing: DrawingPreview | undefined
  let connectorGuide: ConnectorGuide | undefined
  let selectedConnector: EntityId | undefined
  let editingEntityId: EntityId | undefined
  let view = { width: 1, height: 1 }
  let currentDpr = 1
  let camera: Camera = { center: { x: 0, y: 0 }, zoom: 1 }
  let document: CanvasDocument | undefined
  let index: SpatialIndex | undefined
  let preview: ReadonlyMap<EntityId, Box> = new Map()
  let coverage: Box | undefined
  let previousDetail = false
  let previousTextTier = 2
  let frame = 0
  let interacting = false
  let draws = 0
  const graphicsPool: Graphics[] = []
  const labels = new Map<string, Text>()
  const textNodes = new Map<EntityId, Text>()
  const kanbanViewports = new Map<EntityId, KanbanViewport>()
  const kanbanSprites = new Map<EntityId, { entity: KanbanEntity; viewport: KanbanViewport; theme: ThemeMode; tier: number; sprite: Sprite }>()

  function textResolutionTier() {
    const raw = camera.zoom * currentDpr
    return raw >= 2.6 ? 4 : raw >= 1.6 ? 3 : 2
  }
  const imageSprites = new Map<EntityId, { image: HTMLImageElement; sprite?: Sprite }>()
  let graphicsUsed = 0
  let currentGraphics: Graphics | undefined
  let pendingFill: string | undefined
  let pendingLinks = false

  function batch() {
    if (currentGraphics) return currentGraphics
    const graphics = graphicsPool[graphicsUsed] ?? new Graphics()
    graphicsPool[graphicsUsed++] = graphics
    world.addChild(graphics)
    currentGraphics = graphics
    return graphics
  }

  function flush() {
    if (pendingFill !== undefined) currentGraphics!.fill(pendingFill)
    if (pendingLinks) currentGraphics!.stroke({ color: theme.link, width: 2 })
    pendingFill = undefined
    pendingLinks = false
  }

  function label(
    key: string,
    content: string,
    x: number,
    y: number,
    width: number,
    height: number,
    options?: { bold?: boolean; centered?: boolean },
  ) {
    if (!content || width < 10 || height < 14) return
    flush()
    currentGraphics = undefined
    const bold = Boolean(options?.bold)
    const centered = Boolean(options?.centered)
    const align = centered ? 'center' : 'left'
    const fillColor = centered && themeMode === 'light' ? theme.espresso : theme.text
    const targetRes = textResolutionTier()
    let text = labels.get(key)
    if (!text) {
      text = new Text({
        resolution: targetRes,
        style: {
          fontFamily: fonts.body,
          fontSize: 14,
          fill: fillColor,
          align,
          fontWeight: bold ? '700' : '500',
          wordWrap: true,
          breakWords: true,
          lineHeight: 18,
        },
      })
      labels.set(key, text)
    } else {
      if (text.resolution !== targetRes) text.resolution = targetRes
      if (text.style.fill !== fillColor) text.style.fill = fillColor
      if (text.style.align !== align) text.style.align = align
      const weight = bold ? '700' : '500'
      if (text.style.fontWeight !== weight) text.style.fontWeight = weight
    }
    const lines = Math.max(1, Math.floor(height / 18))
    const wrapped = content.split('\n').slice(0, lines).join('\n').slice(0, Math.max(1, Math.floor(width / 5) * lines))
    if (text.text !== wrapped) text.text = wrapped
    if (text.style.wordWrapWidth !== width) text.style.wordWrapWidth = width
    text.scale.set(1)
    if (text.height > height) text.height = height
    if (centered) {
      const offsetX = Math.max(0, (width - text.width) / 2)
      const offsetY = Math.max(0, (height - text.height) / 2)
      text.position.set(x + offsetX, y + offsetY)
    } else {
      text.position.set(x, y)
    }
    world.addChild(text)
  }

  function addTextEntity(entity: TextEntity, box: Box) {
    if (entity.id === editingEntityId) return
    flush()
    currentGraphics = undefined
    let node = textNodes.get(entity.id)
    const family = fontStack(fonts[entity.font])
    const fill = resolveInkColor(entity.color, themeMode)
    const lineHeight = Math.round(entity.fontSize * 1.25)
    const maxSafeRes = Math.max(1, Math.floor(2048 / Math.max(24, entity.fontSize * 2)))
    const targetRes = Math.min(textResolutionTier(), maxSafeRes)
    if (!node) {
      node = new Text({
        resolution: targetRes,
        style: {
          fontFamily: family,
          fontSize: entity.fontSize,
          fontWeight: '500',
          fill,
          align: entity.align,
          lineHeight,
          wordWrap: entity.wrap,
          wordWrapWidth: Math.max(10, box.width),
          breakWords: entity.wrap,
        },
      })
      textNodes.set(entity.id, node)
    } else {
      if (node.resolution !== targetRes) node.resolution = targetRes
      if (node.style.fontFamily !== family) node.style.fontFamily = family
      if (node.style.fontSize !== entity.fontSize) node.style.fontSize = entity.fontSize
      if (node.style.lineHeight !== lineHeight) node.style.lineHeight = lineHeight
      if (node.style.fill !== fill) node.style.fill = fill
      if (node.style.align !== entity.align) node.style.align = entity.align
      if (node.style.wordWrap !== entity.wrap) node.style.wordWrap = entity.wrap
      if (node.style.breakWords !== entity.wrap) node.style.breakWords = entity.wrap
      const wrapWidth = Math.max(10, box.width)
      if (node.style.wordWrapWidth !== wrapWidth) node.style.wordWrapWidth = wrapWidth
    }
    if (node.text !== entity.text) node.text = entity.text
    node.alpha = entity.opacity / 100
    const offsetX = entity.align === 'center' ? Math.max(0, (box.width - node.width) / 2)
      : entity.align === 'right' ? Math.max(0, box.width - node.width) : 0
    node.position.set(box.x + offsetX, box.y)
    world.addChild(node)
  }

  function detailedBody(entity: Exclude<CanvasEntity, { kind: 'connector' }>, box: Box) {
    if (entity.id === editingEntityId) return
    const { x, y, width, height } = box
    if (entity.kind === 'note') {
      label(entity.id, entity.text, x + 12, y + 10, width - 24, height - 20)
    } else if (entity.kind === 'shape' && entity.text) {
      const insetX = entity.shape === 'ellipse' ? Math.max(14, Math.round(width * 0.14)) : 12
      const insetY = entity.shape === 'ellipse' ? Math.max(10, Math.round(height * 0.14)) : 10
      label(entity.id, entity.text, x + insetX, y + insetY, width - insetX * 2, height - insetY * 2, { centered: true })
    }
  }

  function addKanban(entity: KanbanEntity, box: Box) {
    flush()
    currentGraphics = undefined
    const viewport = kanbanViewports.get(entity.id) ?? initialKanbanViewport
    const tier = Math.min(3, textResolutionTier())
    let cached = kanbanSprites.get(entity.id)
    if (
      cached?.entity.content !== entity.content ||
      cached?.entity.title !== entity.title ||
      cached?.entity.box.width !== box.width ||
      cached?.entity.box.height !== box.height ||
      cached?.viewport !== viewport ||
      cached?.theme !== themeMode ||
      cached?.tier !== tier
    ) {
      cached?.sprite.destroy({ texture: true, textureSource: true })
      const surface = window.document.createElement('canvas')
      paintKanban(entity, viewport, surface, theme, tier)
      cached = { entity, viewport, theme: themeMode, tier, sprite: new Sprite(Texture.from(surface)) }
      kanbanSprites.set(entity.id, cached)
    }
    cached.sprite.position.set(box.x, box.y)
    cached.sprite.width = box.width
    cached.sprite.height = box.height
    world.addChild(cached.sprite)
  }

  function freeImage(id: EntityId) {
    const image = imageSprites.get(id)
    if (!image) return
    imageSprites.delete(id)
    image.image.onload = null
    image.image.onerror = null
    image.image.removeAttribute('src')
    image.sprite?.destroy({ texture: true, textureSource: true })
  }

  function addImage(entity: ImageEntity, box: Box) {
    let cached = imageSprites.get(entity.id)
    if (!cached) {
      const image = new Image()
      const pending: { image: HTMLImageElement; sprite?: Sprite } = { image }
      cached = pending
      imageSprites.set(entity.id, pending)
      image.onload = () => {
        const size = Math.min(1, 4096 / Math.max(image.naturalWidth, image.naturalHeight))
        const surface = window.document.createElement('canvas')
        surface.width = Math.max(1, Math.round(image.naturalWidth * size))
        surface.height = Math.max(1, Math.round(image.naturalHeight * size))
        surface.getContext('2d')!.drawImage(image, 0, 0, surface.width, surface.height)
        pending.sprite = new Sprite(Texture.from(surface))
        coverage = undefined
        schedule()
      }
      image.src = imageSource(entity)
    }
    flush()
    if (!cached.sprite) {
      batch().rect(box.x, box.y, box.width, box.height).fill(theme.imagePlaceholder)
      return
    }
    currentGraphics = undefined
    cached.sprite.position.set(box.x, box.y)
    cached.sprite.width = box.width
    cached.sprite.height = box.height
    world.addChild(cached.sprite)
  }

  function drawDetailedSurface(entity: NoteEntity | ShapeEntity, box: Box) {
    flush()
    const g = batch()
    const { fill, border } = surfaceForEntity(entity, themeMode, theme)
    if (entity.kind === 'note') {
      const r = Math.min(8, box.width / 2, box.height / 2)
      g.roundRect(box.x, box.y + 2.5, box.width, box.height, r)
        .fill({ color: themeMode === 'dark' ? '#000000' : '#594733', alpha: themeMode === 'dark' ? 0.28 : 0.12 })
    }
    drawBodyPath(g, entity, box, true)
    g.fill(fill)
    if (border) g.stroke({ color: border, width: 1.5 })
  }

  function rebuild(bounds: Box, detailed: boolean) {
    world.removeChildren()
    for (let i = 0; i < graphicsUsed; i++) graphicsPool[i].clear()
    graphicsUsed = 0
    currentGraphics = undefined
    if (!document || !index) return
    const visible = index.query(bounds, preview)
    if (document.version === 2) {
      for (const nested of [false, true]) {
        for (const id of visible) {
          const entity = document.entities[id]
          if (entity.kind !== 'frame' || Boolean(entity.parentId) !== nested) continue
          const box = preview.get(id) ?? entity.box
          drawFrame(batch(), box, theme.frame, theme.frameBorder)
          label(id, entity.title, box.x + 8, box.y + 4, box.width - 16, 18, { bold: true })
        }
      }
    }
    for (const id of visible) {
      const entity = document.entities[id]
      if (entity.kind === 'frame') continue
      if (entity.kind === 'connector') {
        if (entity.id === connectorGuide?.connectorId) continue
        const geometry = deriveConnector(document, entity, preview)
        if (!geometry) continue
        if (!pendingLinks) flush()
        drawArrow(batch(), geometry.start, geometry.end, detailed ? 10 : 0)
        pendingLinks = true
        continue
      }
      const box = preview.get(id) ?? entity.box
      if (entity.kind === 'image') {
        addImage(entity, box)
        continue
      }
      if (entity.kind === 'stroke') {
        flush()
        drawStroke(batch(), entity, box, themeMode)
        continue
      }
      if (entity.kind === 'text') {
        addTextEntity(entity, box)
        continue
      }
      if (detailed && entity.kind === 'kanban') {
        addKanban(entity, box)
        continue
      }
      if (detailed && (entity.kind === 'note' || entity.kind === 'shape')) {
        drawDetailedSurface(entity, box)
        detailedBody(entity, box)
        continue
      }
      const { fill } = surfaceForEntity(entity, themeMode, theme)
      if (fill !== pendingFill) flush()
      drawBodyPath(batch(), entity, box, false)
      pendingFill = fill
    }
    flush()
    if (imageSprites.size) {
      const visibleIds = new Set(visible)
      for (const id of imageSprites.keys()) {
        if (!visibleIds.has(id)) freeImage(id)
      }
    }
    for (const [id, cached] of kanbanSprites) {
      if (cached.sprite.parent) continue
      cached.sprite.destroy({ texture: true, textureSource: true })
      kanbanSprites.delete(id)
    }
    for (const [key, text] of labels) {
      if (text.parent) continue
      text.destroy()
      labels.delete(key)
    }
    for (const [key, node] of textNodes) {
      if (node.parent) continue
      node.destroy()
      textNodes.delete(key)
    }
  }

  function paintDrawingOverlay() {
    drawingOverlay.clear()
    if (!drawing) return
    if (drawing.kind === 'stroke') {
      drawStroke(drawingOverlay, drawing, drawing.box, themeMode)
      return
    }
    if (drawing.kind === 'frame') {
      const { x, y, width, height } = drawing.box
      drawingOverlay.roundRect(x, y, width, height, radii.control)
        .fill({ color: theme.panel, alpha: 0.35 }).stroke({ color: theme.selection, width: 1.5 })
      return
    }
    if (drawing.kind === 'marquee') {
      const { x, y, width, height } = drawing.box
      drawingOverlay.rect(x, y, width, height)
        .fill({ color: theme.honey, alpha: themeMode === 'dark' ? 0.14 : 0.18 })
        .stroke({ color: theme.selection, width: 1.5 / Math.max(0.25, camera.zoom) })
      return
    }
    if (drawing.kind === 'note' || drawing.kind === 'shape') {
      const { fill, border } = surfaceForEntity(drawing, themeMode, theme)
      drawBodyPath(drawingOverlay, drawing, drawing.box, true)
      drawingOverlay.fill({ color: fill, alpha: 0.82 })
        .stroke({ color: border ?? theme.selection, width: 1.5 })
    }
  }

  function draw(timestamp: number) {
    frame = 0
    const origin = worldToScreen({ x: 0, y: 0 }, camera, view)
    const gridScale = camera.zoom * 2 ** Math.max(0, Math.ceil(Math.log2(14 / (24 * camera.zoom))))
    grid.tileScale.set(gridScale)
    grid.tilePosition.set(origin.x % (24 * gridScale), origin.y % (24 * gridScale))
    const topLeft = screenToWorld({ x: 0, y: 0 }, camera, view)
    const bounds = { ...topLeft, width: view.width / camera.zoom, height: view.height / camera.zoom }
    const detailed = camera.zoom >= KANBAN_DETAIL_ZOOM
    const tier = textResolutionTier()
    if (!coverage || detailed !== previousDetail || (!interacting && tier !== previousTextTier) || !contains(coverage, bounds)) {
      const marginX = bounds.width * 0.18
      const marginY = bounds.height * 0.18
      coverage = {
        x: bounds.x - marginX,
        y: bounds.y - marginY,
        width: bounds.width + 2 * marginX,
        height: bounds.height + 2 * marginY,
      }
      previousDetail = detailed
      previousTextTier = tier
      rebuild(coverage, detailed)
    }
    world.position.set(origin.x, origin.y)
    world.scale.set(camera.zoom)
    drawingOverlay.position.set(origin.x, origin.y)
    drawingOverlay.scale.set(camera.zoom)
    if (paintedDrawing !== drawing || drawing?.kind === 'marquee') {
      paintedDrawing = drawing
      paintDrawingOverlay()
    }
    connectorOverlay.clear()
    const selectedEntity = selectedConnector ? document?.entities[selectedConnector] : undefined
    const selectedGeometry = document && selectedEntity?.kind === 'connector'
      ? deriveConnector(document, selectedEntity, preview) : null
    for (const geometry of [connectorGuide?.connectorId ? undefined : selectedGeometry, connectorGuide]) {
      if (!geometry) continue
      drawArrow(
        connectorOverlay,
        worldToScreen(geometry.start, camera, view),
        worldToScreen(geometry.end, camera, view),
        10,
      )
      connectorOverlay.stroke({ color: theme.selection, width: 2.5 })
    }
    if (selectedGeometry && !connectorGuide?.connectorId) {
      for (const point of [selectedGeometry.start, selectedGeometry.end]) {
        const screen = worldToScreen(point, camera, view)
        connectorOverlay.circle(screen.x, screen.y, 6).fill(theme.panel).stroke({ color: theme.selection, width: 2 })
      }
    }
    if (connectorGuide?.snapped) {
      const screen = worldToScreen(connectorGuide.snapped, camera, view)
      connectorOverlay.circle(screen.x, screen.y, 7).fill(theme.selection).stroke({ color: theme.panel, width: 2 })
    }
    renderer.render(stage)
    canvas.dataset.draws = String(++draws)
    canvas.dispatchEvent(new CustomEvent('canvas:frame', { detail: timestamp }))
    if (interacting) schedule()
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  return {
    setViewport(next, dpr) {
      view = next
      currentDpr = dpr || 1
      renderer.resize(view.width, view.height, dpr)
      grid.width = view.width
      grid.height = view.height
      schedule()
    },
    setCamera(next) { camera = next; schedule() },
    setScene(next, changedIds) {
      document = next
      if (index && changedIds) index.update(next, changedIds)
      else index = createSpatialIndex(next)
      coverage = undefined
      schedule()
    },
    setPreview(next) { preview = next; coverage = undefined; schedule() },
    setKanbanViewport(id, viewport) {
      kanbanViewports.set(id, viewport)
      coverage = undefined
      schedule()
    },
    setInteracting(active) { interacting = active; if (active) schedule() },
    setConnectorGuide(guide) {
      if (guide?.connectorId !== connectorGuide?.connectorId) coverage = undefined
      connectorGuide = guide
      schedule()
    },
    setSelectedConnector(id) { selectedConnector = id; schedule() },
    setEditingEntity(id) {
      if (editingEntityId === id) return
      editingEntityId = id
      coverage = undefined
      schedule()
    },
    setDrawing(next) { drawing = next; schedule() },
    setTheme(mode) {
      if (mode === themeMode) return
      themeMode = mode
      theme = getThemeColors(mode)
      renderer.background.color = theme.paper
      const nextTexture = gridTexture(theme.grid)
      grid.texture = nextTexture
      texture.destroy(true)
      texture = nextTexture
      paintedDrawing = undefined
      coverage = undefined
      schedule()
    },
    dispose() {
      cancelAnimationFrame(frame)
      world.removeChildren()
      for (const graphics of graphicsPool) graphics.destroy()
      for (const text of labels.values()) text.destroy()
      for (const node of textNodes.values()) node.destroy()
      for (const { sprite } of kanbanSprites.values()) sprite.destroy({ texture: true, textureSource: true })
      for (const id of imageSprites.keys()) freeImage(id)
      stage.destroy({ children: true })
      texture.destroy(true)
      renderer.destroy()
    },
  }
}
