import { StampIcon } from './theme/StampIcon'
import { useEffect, useRef, useState } from 'react'
import { fitCamera, sceneBounds, screenToWorld, worldToScreen, zoomAt, type Camera, type Viewport } from '../canvas/camera'
import { pickConnectorAnchor } from '../canvas/connector-geometry'
import { createSceneRenderer, type SceneRenderer } from '../canvas/scene-renderer'
import { createSpatialIndex } from '../canvas/spatial-index'
import type {
  Anchor,
  Box,
  CanvasEntity,
  EntityId,
  FrameEntity,
  KanbanEntity,
  Point,
  StrokePoint,
  SurfaceColor,
  TextAlign,
  TextEntity,
  TextFont,
  TextSize,
} from '../domain/canvas'
import { buildPastePayload, commitScene, createSceneHistory, redoScene, undoScene, type SceneCommand } from '../domain/canvas-history'
import { computeGroupMove, frameMove } from '../domain/frames'
import { makeStroke, stabilizeStrokePoint } from '../canvas/stroke'
import type { DesktopCommand, DocumentView, SaveStatus } from '../shared/desktop'
import { ActiveObjectEditor } from './ActiveObjectEditor'
import {
  dragBox,
  frameBox,
  hitObject,
  IMAGE_SHORTCUT,
  makeObject,
  marqueeBox,
  measureTextBox,
  queryMarqueeSelection,
  scaleTextDrag,
  selectionBounds,
  TEXT_FONT_SIZES,
  toolShortcuts,
  type Corner,
  type Tool,
} from './canvas-gestures'
import { readLocalImage } from './canvas-image'
import { connectorGuide, fixedAnchor, hitConnectorHandle, pointAtAnchor, type ConnectorGesture } from './connector-gesture'
import { CanvasInspector } from './CanvasInspector'
import { CanvasTools } from './CanvasTools'
import { ShortcutsDialog } from './ShortcutsDialog'
import type { KanbanCommand } from '../domain/kanban/commands'
import { KanbanOverlay, type KanbanControls } from './kanban/KanbanOverlay'
import { initialKanbanViewport, KANBAN_EDIT_ZOOM, KANBAN_HEADER_HEIGHT, type KanbanViewport } from './kanban/layout'
import { createSaveController } from './save-controller'
import {
  DEFAULT_INK_BY_THEME,
  fonts,
  fontStack,
  installTheme,
  loadSceneFonts,
  readThemePreference,
  writeThemePreference,
  type ThemeMode,
} from './theme/tokens'

const saveErrors: Record<string, string> = {
  'invalid-json': 'O documento contém dados inválidos.',
  'invalid-canvas': 'O documento contém dados inválidos.',
  'unsupported-version': 'A versão do documento não é compatível.',
  'invalid-name': 'Informe um nome válido para o arquivo.',
  io: 'Não foi possível gravar o arquivo. Confira o destino e tente novamente.',
  conflict: 'O arquivo foi alterado fora do aplicativo. Use Salvar como para guardar suas alterações.',
  'in-use': 'Este arquivo está aberto em outra janela.',
  'destination-exists': 'Já existe um arquivo .cnv no destino.',
}

type ObjectGesture = {
  type: 'object'
  pointer: number
  start: Point
  zoom: number
  entity: Exclude<CanvasEntity, { kind: 'connector' }>
  groupIds: EntityId[]
  toggledOnDown?: boolean
  corner?: Corner
  box?: Box
  boxes?: Map<EntityId, Box>
  textScale?: number
}
type PanGesture = { type: 'pan'; pointer: number; start: Point; camera: Camera }
type DrawGesture =
  | { type: 'draw'; pointer: number; entity: FrameEntity; origin: Point }
  | { type: 'shape-draw'; pointer: number; tool: 'note' | 'rectangle' | 'ellipse'; origin: Point; screenStart: Point; box?: Box }
  | { type: 'ink'; pointer: number; id: EntityId; points: StrokePoint[] }
  | { type: 'text-box'; pointer: number; origin: Point; screenStart: Point; box?: Box }
  | { type: 'marquee'; pointer: number; origin: Point; screenStart: Point; additive: boolean; base: ReadonlySet<EntityId>; dragged: boolean }

type Draft = { id: EntityId; kind: 'note' | 'shape' | 'text'; shapeKind?: 'rectangle' | 'ellipse'; original: string; text: string }
type TextStyleState = { color: string; font: TextFont; size: TextSize; fontSize: number; align: TextAlign; opacity: number }
type SurfaceDefaults = { note: SurfaceColor; rectangle: SurfaceColor; ellipse: SurfaceColor }

type Projection = {
  id: EntityId
  ids: EntityId[]
  box: Box
  memberBoxes: { id: EntityId; box: Box }[]
  kind: CanvasEntity['kind']
  kanban?: KanbanEntity
  frameTitle?: string
  textEntity?: TextEntity
  surfaceColor?: SurfaceColor
  canDuplicate: boolean
  canReorder: boolean
}

type WorkspaceActions = {
  desktop(command: DesktopCommand): void
  choose(tool: Tool, focus?: boolean): void
  importImages(files: File[], position?: Point): void
  renameFrame(id: EntityId, title: string): void
  draft(text: string): void
  finishNote(confirm: boolean): void
  kanban(command: KanbanCommand): void
  renameKanban(title: string): void
  closeKanban(): void
  scrollKanban(id: EntityId, viewport: KanbanViewport): void
  updateTextStyle(patch: Partial<Pick<TextEntity, 'color' | 'font' | 'size' | 'fontSize' | 'align' | 'opacity'>>): void
  updateSurfaceColor(color: SurfaceColor): void
  updateInkStyle(patch: { color?: string; width?: number }): void
  reorderLayer(direction: 'back' | 'backward' | 'forward' | 'front'): void
  duplicateSelection(): void
  deleteSelection(): void
  stepZoom(factor: number): void
  resetZoom(): void
  fitScene(): void
  toggleTheme(): void
  renameDocument(name: string): Promise<boolean>
}

const emptyPreview = new Map<EntityId, Box>()
const corners: Corner[] = ['nw', 'ne', 'sw', 'se']
const statusText = { unsaved: 'Não salvo', saving: 'Salvando…', saved: 'Salvo', error: 'Falha ao salvar' }

export function CanvasWorkspace({ initial }: { initial: DocumentView }) {
  const workspaceRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const frameTitleInput = useRef<HTMLInputElement>(null)
  const [theme, setTheme] = useState<ThemeMode>(() => readThemePreference())
  const themeRef = useRef<ThemeMode>(theme)
  const rendererRef = useRef<SceneRenderer | null>(null)
  const ink = useRef({ color: DEFAULT_INK_BY_THEME[theme], width: 4 })
  const surfaceDefaults = useRef<SurfaceDefaults>({ note: 'amber', rectangle: 'teal', ellipse: 'slate' })
  const textDefaults = useRef<TextStyleState>({
    color: DEFAULT_INK_BY_THEME[theme], font: 'hand', size: 'm', fontSize: TEXT_FONT_SIZES.m, align: 'left', opacity: 100,
  })
  const clipboardRef = useRef<{ sourceIds: EntityId[]; snapshot: DocumentView['document']; pasteCount: number } | null>(null)
  const actions = useRef<WorkspaceActions | null>(null)
  const kanbanControls = useRef<KanbanControls>(null)
  const kanbanViewports = useRef(new Map<EntityId, KanbanViewport>())
  const [kanban, setKanban] = useState<EntityId | null>(null)
  const [closingKanban, setClosingKanban] = useState<{ entity: KanbanEntity; box: Box; zoom: number } | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [inkStyle, setInkStyle] = useState(ink.current)
  const [surfaceStyle, setSurfaceStyle] = useState<SurfaceDefaults>(surfaceDefaults.current)
  const [textStyle, setTextStyle] = useState<TextStyleState>(textDefaults.current)
  const [imageError, setImageError] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [projection, setProjection] = useState<Projection | null>(null)
  const [selectedConnectorId, setSelectedConnectorId] = useState<EntityId | null>(null)
  const [note, setNote] = useState<Draft | null>(null)
  const [isEmptyScene, setIsEmptyScene] = useState(() => initial.document.order.length === 0)
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false })
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [renderState, setRenderState] = useState<'loading' | 'webgl' | 'error'>('loading')
  const [status, setStatus] = useState<SaveStatus>({
    state: initial.fileName ? 'saved' : 'unsaved', fileName: initial.fileName,
  })
  const [draftName, setDraftName] = useState('Sem título')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [renameError, setRenameError] = useState<string | null>(null)
  const title = status.fileName ?? draftName

  useEffect(() => { document.title = title + ' · Basalt' }, [title])

  useEffect(() => {
    window.canvasDesktop.setWindowTheme?.(themeRef.current)
  }, [])

  function applyTheme(next: ThemeMode) {
    const previous = themeRef.current
    if (next === previous) return
    themeRef.current = next
    setTheme(next)
    installTheme(document.documentElement, next)
    writeThemePreference(next)
    window.canvasDesktop.setWindowTheme?.(next)
    rendererRef.current?.setTheme(next)
    if (ink.current.color.toLowerCase() === DEFAULT_INK_BY_THEME[previous]) {
      ink.current = { ...ink.current, color: DEFAULT_INK_BY_THEME[next] }
      setInkStyle(ink.current)
    }
    if (textDefaults.current.color.toLowerCase() === DEFAULT_INK_BY_THEME[previous]) {
      textDefaults.current = { ...textDefaults.current, color: DEFAULT_INK_BY_THEME[next] }
      setTextStyle(textDefaults.current)
    }
  }

  useEffect(() => {
    const workspace = workspaceRef.current!
    const canvas = canvasRef.current!
    const viewport = viewportRef.current!
    const api = window.canvasDesktop
    const save = createSaveController(api, initial, setStatus)
    let renderer: SceneRenderer | undefined
    let disposed = false
    let fitted = false
    let closing = false
    let camera = fitCamera(null, { width: 1, height: 1 })
    let cameraAnim = 0
    let view: Viewport = { width: 1, height: 1 }
    let history = createSceneHistory(initial.document)
    const index = createSpatialIndex(history.document)
    let from: Anchor | undefined
    let activeTool: Tool = 'select'
    let selectedIds = new Set<EntityId>()
    let editingNote: Draft | undefined
    let editingKanban: EntityId | undefined
    let exitingKanban: EntityId | undefined
    let exitTimer: number | undefined
    let gesture: ObjectGesture | PanGesture | ConnectorGesture | DrawGesture | undefined
    let importQueue = Promise.resolve()
    let space = false

    function cancelCameraAnim() {
      if (cameraAnim) {
        cancelAnimationFrame(cameraAnim)
        cameraAnim = 0
      }
    }

    function primarySelected(): EntityId | undefined {
      return selectedIds.size === 1 ? [...selectedIds][0] : undefined
    }

    function activePreviewMap(): ReadonlyMap<EntityId, Box> | undefined {
      if (gesture?.type !== 'object') return undefined
      if (gesture.boxes) return gesture.boxes
      if (gesture.box) return new Map([[gesture.entity.id, gesture.box]])
      return undefined
    }

    function syncUiIndicators() {
      setIsEmptyScene(history.document.order.length === 0)
      setHistoryState({ canUndo: history.undo.length > 0, canRedo: history.redo.length > 0 })
    }

    function project() {
      const exiting = exitingKanban ? history.document.entities[exitingKanban] : undefined
      if (exiting?.kind === 'kanban') {
        const position = worldToScreen(exiting.box, camera, view)
        setClosingKanban({
          entity: exiting,
          box: { ...position, width: exiting.box.width * camera.zoom, height: exiting.box.height * camera.zoom },
          zoom: camera.zoom,
        })
      } else {
        setClosingKanban(null)
      }

      if (selectedIds.size === 0) {
        setProjection(null)
        return
      }

      const previewMap = activePreviewMap()
      const ids = [...selectedIds].filter((id) => Object.hasOwn(history.document.entities, id))
      if (!ids.length) {
        setProjection(null)
        return
      }

      const canDuplicate = ids.some((id) => history.document.entities[id]?.kind !== 'connector')
      const canReorder = ids.length > 0

      if (ids.length === 1) {
        const entity = history.document.entities[ids[0]]
        if (!entity || entity.kind === 'connector') {
          setProjection(null)
          return
        }
        const box = previewMap?.get(entity.id) ?? entity.box
        const position = worldToScreen(box, camera, view)
        const screenBox = { ...position, width: box.width * camera.zoom, height: box.height * camera.zoom }
        const surfaceColor: SurfaceColor | undefined = entity.kind === 'note'
          ? (entity.color ?? 'amber')
          : entity.kind === 'shape'
            ? (entity.color ?? (entity.shape === 'rectangle' ? 'teal' : 'slate'))
            : undefined
        setProjection({
          id: entity.id,
          ids,
          kind: entity.kind,
          kanban: entity.kind === 'kanban' ? entity : undefined,
          frameTitle: entity.kind === 'frame' ? entity.title : undefined,
          textEntity: entity.kind === 'text' ? entity : undefined,
          surfaceColor,
          box: screenBox,
          memberBoxes: [],
          canDuplicate,
          canReorder,
        })
        return
      }

      const bounds = selectionBounds(history.document, selectedIds, previewMap)
      if (!bounds) {
        setProjection(null)
        return
      }
      const pos = worldToScreen(bounds, camera, view)
      const memberBoxes: { id: EntityId; box: Box }[] = []
      let sharedColor: SurfaceColor | 'mixed' | undefined
      for (const id of ids) {
        const entity = history.document.entities[id]
        if (!entity || entity.kind === 'connector') continue
        const b = previewMap?.get(id) ?? entity.box
        const p = worldToScreen(b, camera, view)
        memberBoxes.push({ id, box: { ...p, width: b.width * camera.zoom, height: b.height * camera.zoom } })
        if (entity.kind === 'note' || entity.kind === 'shape') {
          const c: SurfaceColor = entity.color ?? (entity.kind === 'note' ? 'amber' : entity.shape === 'rectangle' ? 'teal' : 'slate')
          if (sharedColor === undefined) sharedColor = c
          else if (sharedColor !== c) sharedColor = 'mixed'
        }
      }
      setProjection({
        id: ids[0],
        ids,
        kind: history.document.entities[ids[0]].kind,
        surfaceColor: sharedColor === 'mixed' ? undefined : sharedColor,
        box: { ...pos, width: bounds.width * camera.zoom, height: bounds.height * camera.zoom },
        memberBoxes,
        canDuplicate,
        canReorder,
      })
    }

    function updateCamera(next: Camera) {
      camera = next
      setZoom(next.zoom)
      canvas.dataset.cameraZoom = String(next.zoom)
      canvas.dataset.cameraX = String(next.center.x)
      canvas.dataset.cameraY = String(next.center.y)
      renderer?.setCamera(next)
      if (selectedIds.size || exitingKanban) project()
    }

    function animateCameraTo(target: Camera) {
      cancelCameraAnim()
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        updateCamera(target)
        return
      }
      const fromCam = camera
      const startTime = performance.now()
      const duration = 160
      function step(now: number) {
        const t = Math.min(1, (now - startTime) / duration)
        const eased = 1 - (1 - t) ** 3
        updateCamera({
          zoom: fromCam.zoom + (target.zoom - fromCam.zoom) * eased,
          center: {
            x: fromCam.center.x + (target.center.x - fromCam.center.x) * eased,
            y: fromCam.center.y + (target.center.y - fromCam.center.y) * eased,
          },
        })
        if (t < 1) cameraAnim = requestAnimationFrame(step)
        else cameraAnim = 0
      }
      cameraAnim = requestAnimationFrame(step)
    }

    function updateHistory(next: typeof history, ids: EntityId[]) {
      if (next === history) return
      history = next
      index.update(next.document, ids)
      renderer?.setScene(next.document, ids)
      let pruned = false
      for (const id of [...selectedIds]) {
        if (!Object.hasOwn(next.document.entities, id)) {
          selectedIds.delete(id)
          pruned = true
        }
      }
      if (editingKanban && !Object.hasOwn(next.document.entities, editingKanban)) {
        editingKanban = undefined
        setKanban(null)
      }
      if (pruned || selectedIds.size) project()
      updateConnectorSelection()
      syncUiIndicators()
      save.changed(next.document)
    }

    function commit(command: SceneCommand) {
      const next = commitScene(history, command)
      updateHistory(next, next.undo.at(-1)?.deltas.map(({ id }) => id) ?? [])
    }

    function updateConnectorSelection() {
      const single = primarySelected()
      const id = single && history.document.entities[single]?.kind === 'connector' ? single : undefined
      if (id) canvas.dataset.selectedConnector = id
      else delete canvas.dataset.selectedConnector
      setSelectedConnectorId(id ?? null)
      renderer?.setSelectedConnector(id)
    }

    function select(id?: EntityId) {
      selectedIds = id ? new Set([id]) : new Set()
      project()
      updateConnectorSelection()
    }

    function selectMany(ids: Iterable<EntityId>) {
      selectedIds = new Set([...ids].filter((id) => Object.hasOwn(history.document.entities, id)))
      project()
      updateConnectorSelection()
    }

    function clearConnector() {
      from = undefined
      setLinking(false)
      delete canvas.dataset.connectorSnap
      renderer?.setConnectorGuide()
    }

    function updateConnector(point: Point, attachment?: ConnectorGesture['attachment']) {
      const document = history.document
      const cursor = screenToWorld(point, camera, view)
      const anchor = pickConnectorAnchor(
        document,
        index,
        point,
        camera,
        view,
        attachment ? fixedAnchor(attachment).itemId : undefined,
      )
      if (anchor) canvas.dataset.connectorSnap = anchor.itemId + ':' + anchor.side
      else delete canvas.dataset.connectorSnap
      if (attachment) {
        renderer?.setConnectorGuide(connectorGuide(document, attachment, cursor, anchor))
      } else {
        const snapped = anchor ? pointAtAnchor(document, anchor) : undefined
        renderer?.setConnectorGuide(snapped ? { start: snapped, end: snapped, snapped } : undefined)
      }
      return anchor
    }

    function startConnector(event: PointerEvent, attachment: ConnectorGesture['attachment']) {
      viewport.setPointerCapture(event.pointerId)
      gesture = {
        type: 'connector',
        pointer: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        dragged: false,
        attachment,
      }
      if (attachment.kind === 'reconnect' || attachment.waiting) updateConnector(inViewport(event), attachment)
    }

    function finishConnector(event: PointerEvent, previous: ConnectorGesture) {
      const point = inViewport(event)
      const { attachment } = previous
      const dragged = previous.dragged || Math.hypot(event.clientX - previous.start.x, event.clientY - previous.start.y) >= 4
      const anchor = updateConnector(point, attachment)
      cancelGesture(event)
      if (attachment.kind === 'reconnect') {
        if (dragged && anchor) commit({ type: 'set-connector-anchor', id: attachment.entity.id, endpoint: attachment.endpoint, anchor })
        return
      }
      if (!attachment.waiting && !dragged) {
        from = attachment.start
        setLinking(true)
        updateConnector(point, { ...attachment, waiting: true })
      } else if (anchor) {
        const id = crypto.randomUUID()
        commit({ type: 'add', entity: { id, kind: 'connector', start: attachment.start, end: anchor } })
        choose('select')
        select(id)
      }
    }

    function finishNote(confirm: boolean) {
      const draft = editingNote
      if (!draft) return
      editingNote = undefined
      renderer?.setEditingEntity(undefined)
      setNote(null)
      if (draft.kind === 'note') {
        if (confirm) commit({ type: 'set-note-text', id: draft.id, text: draft.text })
        return
      }
      if (draft.kind === 'shape') {
        if (confirm) commit({ type: 'set-shape-text', id: draft.id, text: draft.text.trim() ? draft.text : '' })
        return
      }
      const entity = history.document.entities[draft.id]
      if (entity?.kind !== 'text') return
      const nextText = confirm ? draft.text : draft.original
      if (!nextText.trim()) {
        commit({ type: 'remove', id: draft.id })
        return
      }
      const measured = measureTextBox(nextText, entity.font, entity.fontSize, entity.wrap ? entity.box.width : undefined)
      commit({ type: 'set-text-content', id: draft.id, text: nextText, box: { ...entity.box, ...measured } })
    }

    function closeKanban() {
      if (!editingKanban) return true
      if (kanbanControls.current?.finish() === false) return false
      const closed = editingKanban
      editingKanban = undefined
      setKanban(null)
      clearTimeout(exitTimer)
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        exitingKanban = undefined
        setClosingKanban(null)
      } else {
        exitingKanban = closed
        project()
        exitTimer = window.setTimeout(() => {
          exitingKanban = undefined
          setClosingKanban(null)
        }, 120)
      }
      return true
    }

    function activate(entity: CanvasEntity | undefined) {
      if (entity?.kind === 'frame') {
        select(entity.id)
        requestAnimationFrame(() => { frameTitleInput.current?.focus(); frameTitleInput.current?.select() })
        return
      }
      if (entity?.kind === 'kanban') {
        if (camera.zoom < KANBAN_EDIT_ZOOM || editingKanban === entity.id || !closeKanban()) return
        clearTimeout(exitTimer)
        exitingKanban = undefined
        setClosingKanban(null)
        finishNote(true)
        select(entity.id)
        editingKanban = entity.id
        setKanban(entity.id)
        return
      }
      if ((entity?.kind !== 'note' && entity?.kind !== 'text' && entity?.kind !== 'shape') ||
        editingNote?.id === entity.id || !closeKanban()) return
      finishNote(true)
      select(entity.id)
      const currentText = entity.kind === 'shape' ? (entity.text ?? '') : entity.text
      editingNote = {
        id: entity.id,
        kind: entity.kind,
        shapeKind: entity.kind === 'shape' ? entity.shape : undefined,
        original: currentText,
        text: currentText,
      }
      renderer?.setEditingEntity(entity.id)
      setNote(editingNote)
    }

    function createAndEditText(origin: Point, box?: Box) {
      const id = crypto.randomUUID()
      const style = textDefaults.current
      const size = measureTextBox('', style.font, style.fontSize, box ? box.width : undefined)
      const entity: TextEntity = {
        id,
        kind: 'text',
        box: box ? { ...box, height: Math.max(box.height, size.height) } : { ...origin, ...size },
        text: '',
        color: style.color,
        font: style.font,
        size: style.size,
        fontSize: style.fontSize,
        align: style.align,
        opacity: style.opacity,
        wrap: Boolean(box),
      }
      commit({ type: 'add', entity })
      choose('select', false)
      select(entity.id)
      activate(entity)
    }

    function choose(next: Tool, focus = true) {
      if (!closeKanban()) return
      finishNote(true)
      cancelGesture()
      clearConnector()
      activeTool = next
      setTool(next)
      if (focus) canvas.focus({ preventScroll: true })
    }

    function copySelection() {
      if (!selectedIds.size) return
      const nonConnector = [...selectedIds].some((id) => history.document.entities[id]?.kind !== 'connector')
      if (!nonConnector) return
      clipboardRef.current = {
        sourceIds: [...selectedIds],
        snapshot: history.document,
        pasteCount: 0,
      }
    }

    function pasteSelection() {
      const clip = clipboardRef.current
      if (!clip || closing || !closeKanban()) return false
      finishNote(true)
      clip.pasteCount += 1
      const offset = { x: 24 * clip.pasteCount, y: 24 * clip.pasteCount }
      const clones = buildPastePayload(clip.snapshot, new Set(clip.sourceIds), offset)
      if (!clones.length) return false
      commit({ type: 'paste-entities', entities: clones })
      choose('select', false)
      selectMany(clones.filter((item) => item.kind !== 'connector').map((item) => item.id))
      return true
    }

    function duplicateSelection() {
      if (!selectedIds.size || closing || !closeKanban()) return
      finishNote(true)
      const clones = buildPastePayload(history.document, selectedIds, { x: 24, y: 24 })
      if (!clones.length) return
      commit({ type: 'paste-entities', entities: clones })
      choose('select', false)
      selectMany(clones.filter((item) => item.kind !== 'connector').map((item) => item.id))
    }

    function deleteSelection() {
      if (!selectedIds.size || closing || !closeKanban()) return
      finishNote(true)
      const targets = [...selectedIds]
      if (targets.length === 1) commit({ type: 'remove', id: targets[0] })
      else commit({ type: 'remove-many', ids: targets })
      select()
    }

    function stepZoom(factor: number) {
      let nextZoom = Math.max(0.02, Math.min(4, camera.zoom * factor))
      if (editingKanban && nextZoom < KANBAN_EDIT_ZOOM && !closeKanban()) nextZoom = KANBAN_EDIT_ZOOM
      const centerPoint = { x: view.width / 2, y: view.height / 2 }
      animateCameraTo(zoomAt(centerPoint, nextZoom, camera, view))
    }

    function resetZoom() {
      if (editingKanban && 1 < KANBAN_EDIT_ZOOM && !closeKanban()) return
      const centerPoint = { x: view.width / 2, y: view.height / 2 }
      animateCameraTo(zoomAt(centerPoint, 1, camera, view))
    }

    function fitScene() {
      if (editingKanban && !closeKanban()) return
      animateCameraTo(fitCamera(sceneBounds(history.document), view))
    }

    function importImages(files: File[], position = camera.center) {
      if (!files.length || closing || !closeKanban()) return
      finishNote(true)
      setImageError(null)
      importQueue = importQueue.then(async () => {
        for (const [i, file] of files.entries()) {
          try {
            if (disposed) return
            const entity = await readLocalImage(file, { x: position.x + 16 * i, y: position.y + 16 * i })
            if (disposed) return
            commit({ type: 'add', entity })
            if (!closing && !gesture && !editingNote && !editingKanban) {
              choose('select')
              select(entity.id)
            }
          } catch (error) {
            if (!disposed) setImageError(error instanceof Error ? error.message : 'Não foi possível importar a imagem.')
          }
        }
      })
    }

    function desktop(command: DesktopCommand) {
      if (closing) return
      if (command === 'undo' || command === 'redo') {
        if (editingNote || kanbanControls.current?.hasDraft()) {
          if (isTyping(document.activeElement)) document.execCommand(command)
          return
        }
        cancelGesture()
        clearConnector()
        const transaction = (command === 'undo' ? history.undo : history.redo).at(-1)
        const nextHistory = command === 'undo' ? undoScene(history) : redoScene(history)
        updateHistory(
          nextHistory,
          transaction?.deltas.map(({ id }) => id) ?? [],
        )
        if (command === 'redo' && transaction && selectedIds.size === 0) {
          const added = transaction.deltas
            .filter((d) => d.before === null && d.after !== null && d.after.kind !== 'connector')
            .map((d) => d.id)
          if (added.length) selectMany(added)
        }
        return
      }
      if (command === 'copy') { copySelection(); return }
      if (command === 'paste') { pasteSelection(); return }
      if (command === 'duplicate') { duplicateSelection(); return }
      if (command === 'select-all') { choose('select', false); selectMany(history.document.order); return }
      if (command === 'delete') { deleteSelection(); return }
      if (command === 'zoom-in') { stepZoom(1.25); return }
      if (command === 'zoom-out') { stepZoom(1 / 1.25); return }
      if (command === 'zoom-reset') { resetZoom(); return }
      if (command === 'zoom-fit') { fitScene(); return }
      if (command === 'toggle-theme') { applyTheme(themeRef.current === 'dark' ? 'light' : 'dark'); return }

      if (kanbanControls.current?.finish() === false) {
        if (command === 'request-close') api.respondToClose(false)
        return
      }
      finishNote(true)
      if (command === 'save') void importQueue.then(() => save.flush())
      if (command === 'save-as') void importQueue.then(() => save.saveAs())
      if (command === 'request-close') {
        closing = true
        cancelGesture()
        workspace.inert = true
        void importQueue.then(() => save.prepareClose()).then((allowed) => {
          if (!allowed) {
            closing = false
            workspace.inert = false
          }
          api.respondToClose(allowed)
        })
      }
    }

    function measure() {
      const rect = viewport.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      view = { width: rect.width, height: rect.height }
      if (!fitted) {
        fitted = true
        updateCamera(fitCamera(sceneBounds(initial.document), view))
      }
      renderer?.setViewport(view, window.devicePixelRatio)
      if (selectedIds.size) project()
    }

    function inViewport(event: MouseEvent): Point {
      const rect = viewport.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }

    function wheel(event: WheelEvent) {
      const target = event.target as Element
      const tools = !event.ctrlKey ? target.closest('.canvas-tools') : null
      if (!event.ctrlKey && (target.closest('.board-scroll, .kanban-editor-panel, .tool-options, .text-inspector') ||
        (tools && tools.scrollHeight > tools.clientHeight))) return
      event.preventDefault()
      if (gesture) return
      cancelCameraAnim()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.height : 1)
      let nextZoom = camera.zoom * Math.exp(-delta * 0.0015)
      if (editingKanban && nextZoom < KANBAN_EDIT_ZOOM && !closeKanban()) nextZoom = KANBAN_EDIT_ZOOM
      updateCamera(zoomAt(inViewport(event), nextZoom, camera, view))
    }

    function down(event: PointerEvent) {
      if (gesture) return
      cancelCameraAnim()
      const start = { x: event.clientX, y: event.clientY }
      const target = event.target as HTMLElement
      if (event.button === 1 || (event.button === 0 && (space || activeTool === 'hand') &&
        (target === canvas || target.closest('.selection, [data-kanban-handle]')))) {
        event.preventDefault()
        viewport.setPointerCapture(event.pointerId)
        viewport.classList.add('panning')
        gesture = { type: 'pan', pointer: event.pointerId, start, camera }
        renderer?.setInteracting(true)
        return
      }
      if (event.button !== 0) return
      const corner = target.dataset.resize as Corner | undefined
      const header = editingKanban && target.closest('[data-kanban-handle]') && !target.closest('button, input, form')
      if (target !== canvas && !corner && !header) return
      if (!header && !closeKanban()) return
      event.preventDefault()
      finishNote(true)
      canvas.focus({ preventScroll: true })
      const point = inViewport(event)

      if (activeTool === 'text') {
        viewport.setPointerCapture(event.pointerId)
        select()
        gesture = { type: 'text-box', pointer: event.pointerId, origin: screenToWorld(point, camera, view), screenStart: start }
        return
      }
      if (activeTool === 'frame' || activeTool === 'pen') {
        const origin = screenToWorld(point, camera, view)
        const id = crypto.randomUUID()
        viewport.setPointerCapture(event.pointerId)
        select()
        if (activeTool === 'frame') {
          const entity: FrameEntity = { id, kind: 'frame', title: 'Frame', box: frameBox(origin, origin) }
          gesture = { type: 'draw', pointer: event.pointerId, entity, origin }
          renderer?.setDrawing(entity)
        } else {
          gesture = { type: 'ink', pointer: event.pointerId, id, points: [] }
          sampleInk(event, gesture)
        }
        return
      }
      if (activeTool === 'connector') {
        const startAnchor = from ?? updateConnector(point)
        if (startAnchor) startConnector(event, { kind: 'create', start: startAnchor, waiting: Boolean(from) })
        return
      }
      if (activeTool === 'kanban') {
        const entity = makeObject('kanban', screenToWorld(point, camera, view), crypto.randomUUID())
        commit({ type: 'add', entity })
        choose('select')
        select(entity.id)
        activate(entity)
        return
      }
      if (activeTool === 'note' || activeTool === 'rectangle' || activeTool === 'ellipse') {
        viewport.setPointerCapture(event.pointerId)
        select()
        gesture = {
          type: 'shape-draw',
          pointer: event.pointerId,
          tool: activeTool,
          origin: screenToWorld(point, camera, view),
          screenStart: start,
        }
        return
      }

      const single = primarySelected()
      const current = single ? history.document.entities[single] : undefined
      if (target === canvas && current?.kind === 'connector') {
        const endpoint = hitConnectorHandle(history.document, current, point, camera, view)
        if (endpoint) {
          startConnector(event, { kind: 'reconnect', entity: current, endpoint })
          return
        }
      }

      const explicit = header ? editingKanban : corner ? single : undefined
      const entity = explicit ? history.document.entities[explicit] : hitObject(point, camera, view, history.document, index)

      if (!entity) {
        if (!event.shiftKey) select()
        viewport.setPointerCapture(event.pointerId)
        gesture = {
          type: 'marquee',
          pointer: event.pointerId,
          origin: screenToWorld(point, camera, view),
          screenStart: start,
          additive: event.shiftKey,
          base: new Set(selectedIds),
          dragged: false,
        }
        return
      }

      let toggledOnDown = false
      if (event.shiftKey && !corner && !header) {
        const next = new Set(selectedIds)
        if (next.has(entity.id)) {
          next.delete(entity.id)
          selectMany(next)
          return
        }
        next.add(entity.id)
        toggledOnDown = true
        selectMany(next)
      } else if (!selectedIds.has(entity.id)) {
        select(entity.id)
      }

      if (entity.kind === 'connector') return
      if (selectedIds.size === 1 && entity.kind === 'kanban' && !header && screenToWorld(point, camera, view).y > entity.box.y + KANBAN_HEADER_HEIGHT) return
      viewport.setPointerCapture(event.pointerId)
      gesture = {
        type: 'object',
        pointer: event.pointerId,
        start,
        zoom: camera.zoom,
        corner,
        entity,
        groupIds: [...selectedIds],
        toggledOnDown,
      }
      renderer?.setInteracting(true)
    }

    function sampleInk(event: PointerEvent, drawing: Extract<DrawGesture, { type: 'ink' }>) {
      const events = event.getCoalescedEvents?.() ?? []
      const samples = events.length ? events : [event]
      const minStep = 2.1 / Math.max(0.25, camera.zoom)
      for (let idx = 0; idx < samples.length; idx++) {
        const sample = samples[idx]
        const raw = screenToWorld(inViewport(sample), camera, view)
        const last = drawing.points.at(-1)
        const isPen = sample.pointerType === 'pen'
        const pressure = event.type === 'pointerup' ? last?.pressure : isPen ? sample.pressure : undefined
        if (!last) {
          drawing.points.push(pressure === undefined ? raw : { ...raw, pressure })
          continue
        }
        const dist = Math.hypot(raw.x - last.x, raw.y - last.y)
        const isFinalUp = event.type === 'pointerup' && idx === samples.length - 1
        if (!isPen && !isFinalUp && dist < minStep) continue
        if (last.x === raw.x && last.y === raw.y && last.pressure === pressure) continue
        const point = isPen || isFinalUp ? raw : stabilizeStrokePoint(last, raw, 0.42)
        drawing.points.push(pressure === undefined ? point : { ...point, pressure })
      }
      renderer?.setDrawing(makeStroke(drawing.id, drawing.points, ink.current.color, ink.current.width))
    }

    function move(event: PointerEvent) {
      if (!gesture) {
        const point = inViewport(event)
        if (activeTool === 'connector') {
          updateConnector(point, from ? { kind: 'create', start: from, waiting: true } : undefined)
        } else if (activeTool === 'select') {
          const single = primarySelected()
          const current = single ? history.document.entities[single] : undefined
          const handle = current?.kind === 'connector' && hitConnectorHandle(history.document, current, point, camera, view)
          canvas.toggleAttribute('data-connector-handle', Boolean(handle))
          if (!handle) {
            const hovered = hitObject(point, camera, view, history.document, index)
            if (hovered) canvas.dataset.hover = hovered.kind
            else delete canvas.dataset.hover
          } else {
            delete canvas.dataset.hover
          }
        } else {
          delete canvas.dataset.hover
        }
        return
      }
      if (gesture.pointer !== event.pointerId) return
      if (gesture.type === 'marquee') {
        if (gesture.dragged || Math.hypot(event.clientX - gesture.screenStart.x, event.clientY - gesture.screenStart.y) >= 4) {
          gesture.dragged = true
          const box = marqueeBox(gesture.origin, screenToWorld(inViewport(event), camera, view))
          renderer?.setDrawing({ kind: 'marquee', box })
          const hits = queryMarqueeSelection(box, history.document, index)
          const merged = gesture.additive ? new Set([...gesture.base, ...hits]) : new Set(hits)
          selectMany(merged)
        }
        return
      }
      if (gesture.type === 'shape-draw') {
        if (gesture.box || Math.hypot(event.clientX - gesture.screenStart.x, event.clientY - gesture.screenStart.y) >= 6) {
          const box = frameBox(gesture.origin, screenToWorld(inViewport(event), camera, view))
          gesture.box = box
          const previewEntity = makeObject(gesture.tool, gesture.origin, '__shape-preview', {
            box,
            color: surfaceDefaults.current[gesture.tool],
          })
          if (previewEntity.kind === 'note' || previewEntity.kind === 'shape') {
            renderer?.setDrawing(previewEntity)
          }
        }
        return
      }
      if (gesture.type === 'text-box') {
        if (Math.hypot(event.clientX - gesture.screenStart.x, event.clientY - gesture.screenStart.y) >= 6) {
          const box = frameBox(gesture.origin, screenToWorld(inViewport(event), camera, view))
          gesture.box = box
          renderer?.setDrawing({ id: '__text-preview', kind: 'frame', title: '', box })
        }
        return
      }
      if (gesture.type === 'draw') {
        gesture.entity = { ...gesture.entity, box: frameBox(gesture.origin, screenToWorld(inViewport(event), camera, view)) }
        renderer?.setDrawing(gesture.entity)
        return
      }
      if (gesture.type === 'ink') {
        sampleInk(event, gesture)
        return
      }
      const dx = event.clientX - gesture.start.x
      const dy = event.clientY - gesture.start.y
      if (gesture.type === 'connector') {
        gesture.dragged ||= Math.hypot(dx, dy) >= 4
        if (gesture.dragged || gesture.attachment.kind === 'reconnect' || gesture.attachment.waiting) {
          updateConnector(inViewport(event), gesture.attachment)
        }
      } else if (gesture.type === 'pan') {
        const { center, zoom } = gesture.camera
        updateCamera({ zoom, center: { x: center.x - dx / zoom, y: center.y - dy / zoom } })
      } else if (gesture.box || gesture.boxes || Math.hypot(dx, dy) >= 4) {
        if (gesture.corner) {
          if (gesture.entity.kind === 'text') {
            const scaled = scaleTextDrag(gesture.entity.box, gesture.entity.fontSize, dx / gesture.zoom, dy / gesture.zoom, gesture.corner)
            gesture.box = scaled.box
            gesture.textScale = scaled.fontSize
          } else {
            gesture.box = dragBox(gesture.entity.box, dx / gesture.zoom, dy / gesture.zoom, gesture.corner, gesture.entity.kind === 'image')
            gesture.textScale = undefined
          }
          renderer?.setPreview(new Map([[gesture.entity.id, gesture.box]]))
          project()
        } else if (gesture.groupIds.length > 1) {
          gesture.boxes = computeGroupMove(history.document, gesture.groupIds, dx / gesture.zoom, dy / gesture.zoom)
          renderer?.setPreview(gesture.boxes)
          project()
        } else {
          gesture.box = dragBox(gesture.entity.box, dx / gesture.zoom, dy / gesture.zoom, undefined, false)
          const boxes = gesture.entity.kind === 'frame'
            ? frameMove(history.document, gesture.entity.id, gesture.box)
            : new Map([[gesture.entity.id, gesture.box]])
          renderer?.setPreview(boxes)
          project()
        }
      }
    }

    function cancelGesture(event?: PointerEvent) {
      if (!gesture || (event && gesture.pointer !== event.pointerId)) return
      const previous = gesture
      gesture = undefined
      renderer?.setInteracting(false)
      if (viewport.hasPointerCapture(previous.pointer)) viewport.releasePointerCapture(previous.pointer)
      viewport.classList.remove('panning')
      if (previous.type === 'connector') clearConnector()
      if (
        previous.type === 'draw' ||
        previous.type === 'ink' ||
        previous.type === 'text-box' ||
        previous.type === 'shape-draw' ||
        previous.type === 'marquee'
      ) {
        renderer?.setDrawing()
      }
      if (previous.type === 'object' && (previous.box || previous.boxes)) {
        renderer?.setPreview(emptyPreview)
        project()
      }
    }

    function up(event: PointerEvent) {
      const previous = gesture
      if (!previous || event.pointerId !== previous.pointer) return
      if (previous.type === 'connector') return finishConnector(event, previous)
      if (previous.type === 'ink') sampleInk(event, previous)
      cancelGesture(event)

      if (previous.type === 'object') {
        if (previous.boxes && previous.boxes.size) {
          commit({ type: 'set-boxes', boxes: previous.boxes })
        } else if (previous.box) {
          if (previous.entity.kind === 'text' && previous.textScale !== undefined) {
            commit({ type: 'set-text-style', id: previous.entity.id, style: { fontSize: previous.textScale }, box: previous.box })
          } else {
            commit({ type: 'set-box', id: previous.entity.id, box: previous.box, resize: Boolean(previous.corner) })
          }
        } else if (previous.groupIds.length > 1 && !event.shiftKey && !previous.toggledOnDown) {
          select(previous.entity.id)
        }
      }
      if (previous.type === 'shape-draw') {
        const entity = makeObject(previous.tool, previous.origin, crypto.randomUUID(), {
          box: previous.box,
          color: surfaceDefaults.current[previous.tool],
        })
        commit({ type: 'add', entity })
        choose('select')
        select(entity.id)
        if (entity.kind === 'note') activate(entity)
      }
      if (previous.type === 'text-box') {
        createAndEditText(previous.origin, previous.box)
      }
      if (previous.type === 'draw') {
        const box = frameBox(previous.origin, screenToWorld(inViewport(event), camera, view))
        commit({ type: 'add', entity: { ...previous.entity, box } })
        choose('select')
        select(previous.entity.id)
      }
      if (previous.type === 'ink') {
        commit({ type: 'add', entity: makeStroke(previous.id, previous.points, ink.current.color, ink.current.width) })
      }
    }

    function doubleClick(event: MouseEvent) {
      if ((event.target === canvas || event.target === viewport) && activeTool === 'select') {
        const point = inViewport(event)
        const hit = hitObject(point, camera, view, history.document, index)
        if (hit) activate(hit)
        else createAndEditText(screenToWorld(point, camera, view))
      }
    }

    function isTyping(target: EventTarget | null) {
      return target instanceof HTMLElement &&
        (target.matches('input:not([type="range"]):not([type="color"]), textarea, select') || target.isContentEditable)
    }

    function keydown(event: KeyboardEvent) {
      if (closing) return
      const typing = isTyping(event.target)
      const key = event.key.toLowerCase()
      const mod = event.ctrlKey || event.metaKey

      if (mod && key === 's') {
        event.preventDefault()
        desktop(event.shiftKey ? 'save-as' : 'save')
        return
      }
      if (mod && key === 'o' && !event.shiftKey) {
        event.preventDefault()
        void api.openDocument()
        return
      }
      if (typing) return

      if (mod && (key === 'y' || key === 'z')) {
        event.preventDefault()
        desktop(key === 'y' || event.shiftKey ? 'redo' : 'undo')
        return
      }
      if (mod && key === 'c' && !event.shiftKey) {
        if (selectedIds.size) {
          event.preventDefault()
          copySelection()
        }
        return
      }
      if (mod && key === 'd' && !event.shiftKey) {
        if (selectedIds.size) {
          event.preventDefault()
          duplicateSelection()
        }
        return
      }
      if (mod && key === 'a' && !event.shiftKey) {
        event.preventDefault()
        choose('select', false)
        selectMany(history.document.order)
        return
      }
      if (mod && (key === '=' || key === '+')) {
        event.preventDefault()
        stepZoom(1.25)
        return
      }
      if (mod && key === '-') {
        event.preventDefault()
        stepZoom(1 / 1.25)
        return
      }
      if (mod && key === '0') {
        event.preventDefault()
        resetZoom()
        return
      }
      if (mod && key === '1') {
        event.preventDefault()
        fitScene()
        return
      }

      if (!event.altKey && !mod && !event.shiftKey) {
        if (key === IMAGE_SHORTCUT) {
          event.preventDefault()
          imageInput.current?.click()
          return
        }
        const shortcut = toolShortcuts.get(key)
        if (shortcut) {
          event.preventDefault()
          choose(shortcut)
          return
        }
      }

      if (event.key === '?' || event.key === 'F1') {
        event.preventDefault()
        setShowShortcuts((prev) => !prev)
        return
      }

      if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        space = true
      }
      if (key === 'escape') {
        if (gesture) cancelGesture()
        else if (editingKanban) closeKanban()
        else if (activeTool !== 'select') choose('select')
        else select()
      }
      if ((key === 'delete' || key === 'backspace') && selectedIds.size) {
        event.preventDefault()
        deleteSelection()
      }
      if (key === 'enter' && selectedIds.size === 1 && event.target === canvas) {
        const single = primarySelected()
        if (single) activate(history.document.entities[single])
      }
    }

    function paste(event: ClipboardEvent) {
      if (isTyping(event.target)) return
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'))
      if (files.length) {
        event.preventDefault()
        importImages(files)
        return
      }
      if (clipboardRef.current) {
        event.preventDefault()
        pasteSelection()
      }
    }

    function dragOver(event: DragEvent) {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }

    function drop(event: DragEvent) {
      event.preventDefault()
      const allFiles = Array.from(event.dataTransfer?.files ?? [])
      const cnvFiles = allFiles.filter((file) => file.name.toLowerCase().endsWith('.cnv'))
      const otherFiles = allFiles.filter((file) => !file.name.toLowerCase().endsWith('.cnv'))
      for (const cnvFile of cnvFiles) {
        const diskPath = api.filePath?.(cnvFile) || (cnvFile as File & { path?: string }).path
        if (diskPath && api.openDocumentPath) {
          void api.openDocumentPath(diskPath)
        }
      }
      if (otherFiles.length) {
        importImages(otherFiles, screenToWorld(inViewport(event), camera, view))
      }
    }

    void loadSceneFonts().then(() => disposed ? undefined : createSceneRenderer(canvas, themeRef.current)).then((scene) => {
      if (!scene) return
      if (disposed) return scene.dispose()
      renderer = scene
      rendererRef.current = scene
      scene.setScene(history.document)
      measure()
      scene.setCamera(camera)
      setRenderState('webgl')
    }).catch((error) => {
      console.error(error)
      if (!disposed) setRenderState('error')
    })

    const events = new AbortController()
    const options = { signal: events.signal }
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    window.addEventListener('resize', measure, options)
    viewport.addEventListener('wheel', wheel, { ...options, passive: false })
    viewport.addEventListener('pointerdown', down, options)
    viewport.addEventListener('pointermove', move, options)
    viewport.addEventListener('pointerup', up, options)
    viewport.addEventListener('pointercancel', cancelGesture, options)
    viewport.addEventListener('lostpointercapture', cancelGesture, options)
    viewport.addEventListener('dblclick', doubleClick, options)
    viewport.addEventListener('dragover', dragOver, options)
    viewport.addEventListener('drop', drop, options)
    window.addEventListener('paste', paste, options)
    window.addEventListener('keydown', keydown, options)
    window.addEventListener('keyup', (event) => { if (event.code === 'Space') space = false }, options)
    window.addEventListener('blur', () => { space = false; cancelGesture(); clearConnector() }, options)

    actions.current = {
      desktop,
      choose,
      importImages,
      renameFrame(id, nextTitle) { commit({ type: 'rename-frame', id, title: nextTitle }) },
      draft: (text) => { if (editingNote) editingNote.text = text },
      finishNote(confirm) { finishNote(confirm); canvas.focus({ preventScroll: true }) },
      kanban(command) { if (editingKanban) commit({ type: 'edit-kanban', id: editingKanban, command }) },
      renameKanban(nextTitle) { if (editingKanban) commit({ type: 'rename-kanban', id: editingKanban, title: nextTitle }) },
      scrollKanban(id, position) {
        kanbanViewports.current.set(id, position)
        renderer?.setKanbanViewport(id, position)
      },
      closeKanban() { if (closeKanban()) canvas.focus({ preventScroll: true }) },
      updateTextStyle(patch) {
        textDefaults.current = { ...textDefaults.current, ...patch }
        setTextStyle(textDefaults.current)
        const single = primarySelected()
        if (!single) return
        const current = history.document.entities[single]
        if (current?.kind !== 'text') return
        const nextFont = patch.font ?? current.font
        const nextFontSize = patch.fontSize ?? current.fontSize
        const measured = measureTextBox(current.text, nextFont, nextFontSize, current.wrap ? current.box.width : undefined)
        commit({ type: 'set-text-style', id: single, style: patch, box: { ...current.box, ...measured } })
      },
      updateSurfaceColor(color) {
        if (activeTool === 'note' || activeTool === 'rectangle' || activeTool === 'ellipse') {
          surfaceDefaults.current = { ...surfaceDefaults.current, [activeTool]: color }
          setSurfaceStyle(surfaceDefaults.current)
        }
        if (selectedIds.size) {
          commit({ type: 'set-surface-color', ids: [...selectedIds], color })
        }
      },
      updateInkStyle(patch) {
        ink.current = { ...ink.current, ...patch }
        setInkStyle(ink.current)
      },
      reorderLayer(direction) {
        if (!selectedIds.size) return
        if (selectedIds.size === 1) commit({ type: 'reorder-layer', id: [...selectedIds][0], direction })
        else commit({ type: 'reorder-layers', ids: [...selectedIds], direction })
      },
      duplicateSelection() {
        duplicateSelection()
        canvas.focus({ preventScroll: true })
      },
      deleteSelection() {
        deleteSelection()
        canvas.focus({ preventScroll: true })
      },
      stepZoom,
      resetZoom,
      fitScene,
      toggleTheme() {
        applyTheme(themeRef.current === 'dark' ? 'light' : 'dark')
      },
      async renameDocument(name) {
        if (!api.renameDocument) return false
        const result = await api.renameDocument(name)
        if (!result.ok) {
          setRenameError(saveErrors[result.code] ?? 'Não foi possível renomear o projeto.')
          return false
        }
        setDraftName(result.value.draftName)
        save.renamed(result.value.fileName)
        setRenameError(null)
        return true
      },
    }
    const unsubscribe = api.onCommand(desktop)
    api.ready()
    return () => {
      disposed = true
      cancelCameraAnim()
      clearTimeout(exitTimer)
      actions.current = null
      unsubscribe()
      save.dispose()
      observer.disconnect()
      events.abort()
      rendererRef.current = null
      renderer?.dispose()
    }
  }, [initial])

  const projected = projection?.box
  const isSingleSelection = projection ? projection.ids.length === 1 : false
  const selectionStyle = projected && { top: projected.y, left: projected.x, width: projected.width, height: projected.height }

  const selectedCount = projection ? projection.ids.length : (selectedConnectorId ? 1 : 0)
  const showSurfaceColor = tool === 'note' || tool === 'rectangle' || tool === 'ellipse' ||
    Boolean(projection && (projection.surfaceColor !== undefined || projection.ids.length > 1 && projection.memberBoxes.length > 0))
  const activeSurfaceColor = tool === 'note' || tool === 'rectangle' || tool === 'ellipse'
    ? surfaceStyle[tool]
    : projection?.surfaceColor

  return (
    <main className="workspace" ref={workspaceRef}>
      <header className="document-bar">
        <div className="document-name">
          <div className="project-pill">
            <span className="document-icon"><StampIcon name="document" size={18} /></span>
            {renaming === null ? (
              <button type="button" className="document-title-button" aria-label="Renomear projeto"
                onClick={() => { setRenameError(null); setRenaming(title.replace(/\.cnv$/i, '')) }}>
                <strong>{title}</strong>
                <span className="document-edit-icon"><StampIcon name="pen" size={13} /></span>
              </button>
            ) : (
              <form className="document-rename" onSubmit={(event) => {
                event.preventDefault()
                void actions.current?.renameDocument(renaming).then((ok) => { if (ok) setRenaming(null) })
              }}>
                <input aria-label="Nome do projeto" autoFocus value={renaming}
                  aria-invalid={Boolean(renameError) || undefined}
                  onChange={(event) => { setRenaming(event.target.value); setRenameError(null) }}
                  onBlur={(event) => {
                    if (!event.relatedTarget && !document.hasFocus()) return
                    void actions.current?.renameDocument(renaming).then((ok) => { if (ok) setRenaming(null) })
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Escape') return
                    event.stopPropagation()
                    setRenameError(null)
                    setRenaming(null)
                  }} />
                {renameError && <span className="field-error" role="alert">{renameError}</span>}
              </form>
            )}
            <span className={'save-state ' + status.state} role="status">{statusText[status.state]}</span>
          </div>
          <div className="history-actions action-cluster" role="group" aria-label="Histórico">
            <button
              type="button"
              className="icon-action"
              aria-label="Desfazer"
              title="Desfazer (Ctrl+Z)"
              disabled={!historyState.canUndo}
              onClick={(event) => {
                actions.current?.desktop('undo')
                if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
              }}
            >
              <StampIcon name="undo" size={16} />
            </button>
            <button
              type="button"
              className="icon-action"
              aria-label="Refazer"
              title="Refazer (Ctrl+Y)"
              disabled={!historyState.canRedo}
              onClick={(event) => {
                actions.current?.desktop('redo')
                if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
              }}
            >
              <StampIcon name="redo" size={16} />
            </button>
          </div>
        </div>
        <div className="file-actions">
          <button
            type="button"
            className="icon-action theme-pill"
            data-testid="theme-toggle"
            aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            onClick={(event) => {
              applyTheme(theme === 'dark' ? 'light' : 'dark')
              if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
            }}
          >
            <StampIcon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
          </button>
          <div className="action-cluster" role="group" aria-label="Arquivo">
            <button type="button" className="cluster-btn" onClick={(event) => {
              void window.canvasDesktop.newDocument()
              if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
            }}>Novo canvas</button>
            <span className="cluster-sep" aria-hidden="true" />
            <button type="button" className="cluster-btn" onClick={(event) => {
              void window.canvasDesktop.openDocument()
              if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
            }}>Abrir…</button>
            <span className="cluster-sep" aria-hidden="true" />
            <button type="button" className="cluster-btn" onClick={(event) => {
              actions.current?.desktop('save-as')
              if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
            }}>Salvar como…</button>
          </div>
          <button type="button" className="primary save-btn" onClick={(event) => {
            actions.current?.desktop('save')
            if (event.detail > 0) canvasRef.current?.focus({ preventScroll: true })
          }}>Salvar</button>
        </div>
      </header>

      <div className="canvas-viewport" ref={viewportRef}>
        <canvas
          ref={canvasRef}
          data-testid="canvas-surface"
          data-tool={tool}
          data-renderer={renderState}
          tabIndex={0}
          aria-label="Canvas infinito"
        />

        {isEmptyScene && !note && !kanban && (
          <div className="canvas-empty-state" data-testid="empty-state" aria-hidden="true">
            <div className="empty-card">
              <strong>Seu canvas infinito está pronto</strong>
              <p>Clique duas vezes em qualquer lugar para escrever ou use as ferramentas à esquerda.</p>
              <div className="empty-shortcuts">
                <span><kbd>N</kbd> Nota</span>
                <span><kbd>R</kbd> Retângulo</span>
                <span><kbd>A</kbd> Seta</span>
                <span><kbd>K</kbd> Kanban</span>
                <span><kbd>Espaço</kbd> Navegar</span>
              </div>
            </div>
          </div>
        )}

        {projection && !note && !kanban && (
          <>
            {projection.memberBoxes.map((member) => (
              <div
                key={member.id}
                className="selection-member"
                style={{ top: member.box.y, left: member.box.x, width: member.box.width, height: member.box.height }}
              />
            ))}
            <div
              className={'selection' + (isSingleSelection ? '' : ' multi')}
              style={selectionStyle}
              data-testid="selection"
              data-entity-id={isSingleSelection ? projection.id : undefined}
              data-selection-count={projection.ids.length}
            >
              {isSingleSelection && projection.kind !== 'kanban' && projection.kind !== 'stroke' && corners.map((corner) => (
                <span
                  key={corner}
                  className={'resize-grip ' + corner}
                  data-resize={corner}
                  data-testid={'resize-' + corner}
                />
              ))}
            </div>
          </>
        )}

        {note && projection?.id === note.id && (
          <ActiveObjectEditor
            key={note.id}
            box={projection.box}
            text={note.original}
            variant={note.kind}
            zoom={zoom}
            shapeKind={note.shapeKind}
            textStyle={note.kind === 'text' && projection.textEntity ? {
              fontFamily: fontStack(fonts[projection.textEntity.font]),
              fontSize: projection.textEntity.fontSize * zoom,
              lineHeightPx: Math.round(projection.textEntity.fontSize * 1.25) * zoom,
              color: projection.textEntity.color.toLowerCase() === DEFAULT_INK_BY_THEME.light ||
                projection.textEntity.color.toLowerCase() === DEFAULT_INK_BY_THEME.dark
                ? DEFAULT_INK_BY_THEME[theme]
                : projection.textEntity.color,
              textAlign: projection.textEntity.align,
              opacity: projection.textEntity.opacity,
              wrap: projection.textEntity.wrap,
            } : undefined}
            onChange={(text) => actions.current?.draft(text)}
            onFinish={(confirm) => actions.current?.finishNote(confirm)}
          />
        )}

        {(() => {
          const active = kanban && projection?.id === kanban && projection.kanban
            ? { entity: projection.kanban, box: projection.box, zoom, closing: false }
            : closingKanban ? { ...closingKanban, closing: true } : null
          if (!active) return null
          const id = active.entity.id
          return (
            <KanbanOverlay
              key={id}
              entity={active.entity}
              box={active.box}
              zoom={active.zoom}
              closing={active.closing}
              control={kanbanControls}
              viewport={kanbanViewports.current.get(id) ?? initialKanbanViewport}
              onViewport={(position) => actions.current?.scrollKanban(id, position)}
              onCommand={(command) => actions.current?.kanban(command)}
              onRename={(name) => actions.current?.renameKanban(name)}
              onClose={() => actions.current?.closeKanban()}
            />
          )
        })()}

        <CanvasTools
          active={tool}
          onChange={(next, focus) => actions.current?.choose(next, focus)}
          onImage={() => imageInput.current?.click()}
        />

        <input
          ref={imageInput}
          type="file"
          hidden
          multiple
          accept="image/png,image/jpeg,image/webp"
          aria-label="Arquivos de imagem"
          onChange={(event) => {
            actions.current?.importImages(Array.from(event.currentTarget.files ?? []))
            event.currentTarget.value = ''
          }}
        />

        {!kanban && (
          <CanvasInspector
            tool={tool}
            theme={theme}
            selectedCount={selectedCount}
            canDuplicate={Boolean(projection?.canDuplicate)}
            canReorder={Boolean(projection?.canReorder || selectedConnectorId)}
            showSurfaceColor={showSurfaceColor}
            activeSurfaceColor={activeSurfaceColor}
            onSurfaceColor={(color) => actions.current?.updateSurfaceColor(color)}
            showPen={tool === 'pen'}
            inkStyle={inkStyle}
            onInkChange={(patch) => actions.current?.updateInkStyle(patch)}
            frameInfo={tool === 'select' && isSingleSelection && projection?.frameTitle !== undefined
              ? { id: projection.id, title: projection.frameTitle }
              : undefined}
            frameTitleInputRef={frameTitleInput}
            onFrameRename={(id, nextTitle) => actions.current?.renameFrame(id, nextTitle)}
            onReturnFocus={() => canvasRef.current?.focus()}
            showText={tool === 'text' || Boolean(isSingleSelection && projection?.kind === 'text')}
            textValue={projection?.textEntity ?? textStyle}
            onTextChange={(patch) => actions.current?.updateTextStyle(patch)}
            onLayer={(direction) => actions.current?.reorderLayer(direction)}
            onDuplicate={() => actions.current?.duplicateSelection()}
            onDelete={() => actions.current?.deleteSelection()}
          />
        )}

        {tool === 'connector' && (
          <p role="status" className="connector-hint">
            {linking ? 'Clique no destino da seta' : 'Arraste entre objetos ou clique na origem'}
          </p>
        )}
        {renderState === 'error' && <p className="surface-error" role="alert">Não foi possível iniciar o WebGL.</p>}
        {status.error && (
          <p className="surface-error" role="alert">
            {saveErrors[status.error]}
            {status.recoveryDirectory && <> Cópias de recuperação em {status.recoveryDirectory}.</>}
          </p>
        )}
        {imageError && (
          <div className="surface-error image-error" role="alert">
            {imageError}
            <button type="button" aria-label="Fechar aviso de imagem" onClick={() => setImageError(null)}>
              <StampIcon name="close" />
            </button>
          </div>
        )}

        <div className="canvas-footer" role="toolbar" aria-label="Navegação e zoom">
          <div className="zoom-dock">
            <button type="button" className="zoom-btn" aria-label="Reduzir zoom" title="Reduzir zoom (Ctrl+-)"
              onClick={() => actions.current?.stepZoom(1 / 1.25)}>
              <StampIcon name="minus" size={14} />
            </button>
            <button type="button" className="zoom-readout" aria-label="Resetar zoom para 100%" title="Resetar para 100% (Ctrl+0)"
              onClick={() => actions.current?.resetZoom()}>
              <output data-testid="zoom">{Math.round(zoom * 100)}%</output>
            </button>
            <button type="button" className="zoom-btn" aria-label="Aumentar zoom" title="Aumentar zoom (Ctrl++)"
              onClick={() => actions.current?.stepZoom(1.25)}>
              <StampIcon name="plus" size={14} />
            </button>
            <span className="dock-divider" aria-hidden="true" />
            <button type="button" className="zoom-btn" aria-label="Enquadrar cena" title="Enquadrar toda a cena (Ctrl+1)"
              onClick={() => actions.current?.fitScene()}>
              <StampIcon name="fit" size={15} />
            </button>
          </div>
          <button
            type="button"
            className="help-btn"
            aria-label="Atalhos de teclado"
            title="Atalhos de teclado (?)"
            onClick={() => setShowShortcuts(true)}
          >
            <StampIcon name="help" size={16} />
          </button>
        </div>
      </div>

      {showShortcuts && <ShortcutsDialog onClose={() => setShowShortcuts(false)} />}
    </main>
  )
}
