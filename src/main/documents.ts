import { BrowserWindow, dialog, ipcMain } from 'electron'
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import { rename } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { createEmptyCanvas, validateCanvas } from '../domain/canvas'
import type { CanvasDocument } from '../domain/canvas'
import { channels } from '../shared/desktop'
import type { CloseChoice, DesktopCommand, DocumentView, FileError, FileResult, RenameView, SavedView } from '../shared/desktop'
import { fileFingerprint, readCanvasFile, writeCanvasFile } from './canvas-file'
import { canvasKey, canonicalCanvasPath, focusWindow, makeWindow, showWindow, titleBarOverlayForTheme } from './windows'

type DocumentSession = {
  window: BrowserWindow
  document: CanvasDocument
  path: string | null
  draftName?: string
  fingerprint: string | null
  saving: Promise<unknown>
  ready: boolean
  closing: boolean
  confirming: boolean
  closeQueued: boolean
  allowClose: boolean
}

const sessions = new Map<number, DocumentSession>()
const openPaths = new Map<string, DocumentSession>()
const pendingOpen = new Map<string, Promise<void>>()
const reservedPaths = new Set<string>()
const filters = [{ name: 'Basalt', extensions: ['cnv'] }]

export function sendCommand(window: BrowserWindow, command: DesktopCommand) {
  if (!window.isDestroyed()) window.webContents.send(channels.command, command)
}

function sessionFor(event: IpcMainEvent | IpcMainInvokeEvent): DocumentSession {
  const session = sessions.get(event.sender.id)
  if (!session || event.senderFrame !== event.sender.mainFrame) throw new Error('Unknown document window')
  return session
}

async function createWindow(document: CanvasDocument, path: string | null, fingerprint: string | null) {
  const window = makeWindow()
  const session: DocumentSession = {
    window,
    document,
    path,
    fingerprint,
    saving: Promise.resolve(),
    ready: false,
    closing: false,
    confirming: false,
    closeQueued: false,
    allowClose: false,
  }
  const rendererId = window.webContents.id
  sessions.set(rendererId, session)
  if (path) openPaths.set(canvasKey(path), session)

  window.on('close', (event) => {
    if (session.allowClose || window.webContents.isCrashed()) return
    event.preventDefault()
    if (session.closing) {
      if (!session.confirming) session.closeQueued = true
      return
    }
    session.closing = true
    if (session.ready) sendCommand(window, 'request-close')
  })
  window.once('closed', () => {
    sessions.delete(rendererId)
    if (session.path) openPaths.delete(canvasKey(session.path))
  })

  try {
    return await showWindow(window)
  } catch (error) {
    window.destroy()
    throw error
  }
}



export async function newDocument() {
  await createWindow(createEmptyCanvas(), null, null)
}

async function reportOpenError(code: FileError) {
  const details: Partial<Record<FileError, string>> = {
    'invalid-json': 'O conteúdo do arquivo está danificado.',
    'invalid-canvas': 'O arquivo não contém um canvas válido.',
    'unsupported-version': 'Este arquivo precisa de uma versão mais recente do aplicativo.',
    'in-use': 'Outra janela está salvando nesse local. Tente novamente em instantes.',
  }
  if (BrowserWindow.getAllWindows().length === 0) await newDocument()
  await dialog.showMessageBox({
    type: 'error',
    title: 'Não foi possível abrir o canvas',
    message: details[code] ?? 'Confira se o arquivo ainda está no local indicado e pode ser lido.',
  })
}

export async function openOrFocusCanvas(requested: string): Promise<void> {
  let path: string
  try {
    path = await canonicalCanvasPath(requested)
  } catch {
    return reportOpenError('io')
  }
  const key = canvasKey(path)
  const pending = pendingOpen.get(key)
  if (pending) return pending
  const session = openPaths.get(key)
  if (session) {
    focusWindow(session.window)
    return
  }
  if (reservedPaths.has(key)) return reportOpenError('in-use')
  const opening = (async () => {
    const result = await readCanvasFile(path)
    if (!result.ok) return reportOpenError(result.code)
    await createWindow(result.value.document, path, result.value.fingerprint)
  })()
  pendingOpen.set(key, opening)
  try {
    await opening
  } finally {
    pendingOpen.delete(key)
  }
}

export async function chooseOpen(window: BrowserWindow): Promise<void> {
  const choice = await dialog.showOpenDialog(window, { title: 'Abrir canvas', filters, properties: ['openFile'] })
  if (!choice.canceled) await openOrFocusCanvas(choice.filePaths[0])
}

async function chooseSave(session: DocumentSession): Promise<{ path: string; confirmedName: boolean } | null> {
  const choice = await dialog.showSaveDialog(session.window, {
    title: session.path ? 'Salvar canvas como' : 'Salvar canvas',
    defaultPath: session.path ?? ((session.draftName || 'Sem título') + '.cnv'),
    filters,
  })
  if (choice.canceled || !choice.filePath) return null
  const confirmedName = extname(choice.filePath).toLowerCase() === '.cnv'
  const selected = confirmedName ? choice.filePath : choice.filePath + '.cnv'
  const path = await canonicalCanvasPath(selected).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
    return join(await canonicalCanvasPath(dirname(selected)), basename(selected))
  })
  return { path, confirmedName }
}

async function save(session: DocumentSession, document: CanvasDocument, mode: 'save' | 'save-as'): Promise<FileResult<SavedView>> {
  let reservation: string | undefined
  try {
    const destination = mode === 'save-as' || !session.path
      ? await chooseSave(session) : { path: session.path, confirmedName: true }
    if (!destination) return { ok: false, code: 'cancelled' }
    const { path, confirmedName } = destination
    const key = canvasKey(path)
    const previousKey = session.path ? canvasKey(session.path) : null
    if (reservedPaths.has(key) || pendingOpen.has(key) || (openPaths.has(key) && key !== previousKey)) {
      return { ok: false, code: 'in-use' }
    }
    reservedPaths.add(key)
    reservation = key
    const baseline = confirmedName ? (key === previousKey ? session.fingerprint : await fileFingerprint(path)) : null
    const result = await writeCanvasFile(path, document, baseline)
    if (!result.ok) {
      if (!confirmedName && result.code === 'conflict') return { ok: false, code: 'destination-exists' }
      return result
    }
    if (session.window.isDestroyed()) return { ok: true, value: { fileName: basename(path) } }
    if (previousKey !== null) openPaths.delete(previousKey)
    session.fingerprint = result.value.fingerprint
    session.path = path
    session.draftName = undefined
    session.document = document
    openPaths.set(key, session)
    return { ok: true, value: { fileName: basename(path) } }
  } catch {
    return { ok: false, code: 'io' }
  } finally {
    if (reservation) reservedPaths.delete(reservation)
  }
}

function normalizeProjectName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const trimmed = input.trim().replace(/\.cnv$/i, '').trim()
  if (!trimmed || trimmed === '.' || trimmed === '..' || /[\\/:*?"<>|\x00-\x1f]/.test(trimmed) || /[. ]$/.test(trimmed)) {
    return null
  }
  return trimmed
}

async function renameSession(session: DocumentSession, requested: unknown): Promise<FileResult<RenameView>> {
  const clean = normalizeProjectName(requested)
  if (!clean) return { ok: false, code: 'invalid-name' }
  if (!session.path) {
    session.draftName = clean
    return { ok: true, value: { fileName: null, draftName: clean } }
  }
  let reservation: string | undefined
  try {
    const fileName = clean + '.cnv'
    const nextPath = join(await canonicalCanvasPath(dirname(session.path)), fileName)
    if (nextPath === session.path) return { ok: true, value: { fileName, draftName: clean } }
    const key = canvasKey(nextPath)
    const previousKey = canvasKey(session.path)
    if (reservedPaths.has(key) || pendingOpen.has(key) || (openPaths.has(key) && key !== previousKey)) {
      return { ok: false, code: 'in-use' }
    }
    reservedPaths.add(key)
    reservation = key
    if (key !== previousKey && await fileFingerprint(nextPath)) {
      return { ok: false, code: 'destination-exists' }
    }
    await rename(session.path, nextPath)
    if (session.window.isDestroyed()) return { ok: true, value: { fileName, draftName: clean } }
    openPaths.delete(previousKey)
    session.path = nextPath
    session.draftName = undefined
    openPaths.set(key, session)
    return { ok: true, value: { fileName, draftName: clean } }
  } catch {
    return { ok: false, code: 'io' }
  } finally {
    if (reservation) reservedPaths.delete(reservation)
  }
}

async function confirmClose(session: DocumentSession): Promise<CloseChoice> {
  session.confirming = true
  try {
    const { response } = await dialog.showMessageBox(session.window, {
      type: 'question',
      buttons: ['Salvar', 'Não salvar', 'Cancelar'],
      defaultId: 0,
      cancelId: 2,
      title: 'Alterações não salvas',
      message: 'Deseja salvar as alterações antes de fechar?',
      detail: 'Se você escolher Não salvar, as alterações não salvas serão perdidas.',
    })
    return response === 0 ? 'save' : response === 1 ? 'discard' : 'cancel'
  } finally {
    session.confirming = false
  }
}

export function registerDocumentIpc() {
  ipcMain.on(channels.ready, (event) => {
    const session = sessionFor(event)
    if (session.ready) return
    session.ready = true
    if (session.closing) sendCommand(session.window, 'request-close')
  })
  ipcMain.on(channels.setTheme, (event, mode: unknown) => {
    const session = sessionFor(event)
    if (session.window.isDestroyed() || (mode !== 'light' && mode !== 'dark')) return
    session.window.setTitleBarOverlay?.(titleBarOverlayForTheme(mode))
    session.window.setBackgroundColor(mode === 'dark' ? '#181614' : '#e3e0ca')
  })
  ipcMain.on(channels.close, (event, allow: unknown) => {
    const session = sessionFor(event)
    if (!session.closing) return
    if (allow === true) {
      session.closeQueued = false
      session.closing = false
      session.allowClose = true
      session.window.close()
      return
    }
    if (session.closeQueued && !session.window.isDestroyed()) {
      session.closeQueued = false
      sendCommand(session.window, 'request-close')
      return
    }
    session.closing = false
  })
  ipcMain.handle(channels.current, (event): FileResult<DocumentView> => {
    const session = sessionFor(event)
    return {
      ok: true,
      value: {
        document: session.document, fileName: session.path ? basename(session.path) : null,
      },
    }
  })
  ipcMain.handle(channels.new, (event) => {
    sessionFor(event)
    return newDocument()
  })
  ipcMain.handle(channels.open, (event) => chooseOpen(sessionFor(event).window))
  ipcMain.handle(channels.openPath, async (event, requested: unknown) => {
    sessionFor(event)
    if (typeof requested === 'string' && requested.trim() && extname(requested).toLowerCase() === '.cnv') {
      await openOrFocusCanvas(requested)
    }
  })
  ipcMain.handle(channels.save, (event, document: unknown, mode: unknown): Promise<FileResult<SavedView>> => {
    const session = sessionFor(event)
    const decoded = validateCanvas(document)
    if (!decoded.ok || (mode !== 'save' && mode !== 'save-as')) {
      return Promise.resolve({ ok: false, code: 'invalid-canvas' })
    }
    const saving = session.saving.then(() => save(session, decoded.document, mode))
    session.saving = saving
    return saving
  })
  ipcMain.handle(channels.rename, (event, name: unknown): Promise<FileResult<RenameView>> => {
    const session = sessionFor(event)
    const renaming = session.saving.then(() => renameSession(session, name))
    session.saving = renaming
    return renaming
  })
  ipcMain.handle(channels.confirmClose, (event): Promise<CloseChoice> => confirmClose(sessionFor(event)))
}
