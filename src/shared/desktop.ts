import type { CanvasDocument, DecodeError } from '../domain/canvas'

export type FileError = DecodeError | 'io' | 'conflict' | 'in-use' | 'destination-exists' | 'cancelled' | 'invalid-name'
export type FileResult<T> = { ok: true; value: T } | { ok: false; code: FileError; recoveryDirectory?: string }
export type DocumentView = { document: CanvasDocument; fileName: string | null }
export type SavedView = { fileName: string }
export type RenameView = { fileName: string | null; draftName: string }
export type CloseChoice = 'save' | 'discard' | 'cancel'
export type DesktopCommand =
  | 'save' | 'save-as' | 'undo' | 'redo' | 'request-close'
  | 'copy' | 'paste' | 'duplicate' | 'select-all' | 'delete'
  | 'zoom-in' | 'zoom-out' | 'zoom-reset' | 'zoom-fit' | 'toggle-theme'
export type SaveStatus = {
  state: 'unsaved' | 'saving' | 'saved' | 'error'
  fileName: string | null
  error?: Exclude<FileError, 'cancelled'>
  recoveryDirectory?: string
}

export interface DesktopApi {
  currentDocument(): Promise<FileResult<DocumentView>>
  newDocument(): Promise<void>
  openDocument(): Promise<void>
  openDocumentPath?(path: string): Promise<void>
  filePath?(file: File): string
  setWindowTheme?(mode: 'light' | 'dark'): void
  saveDocument(document: CanvasDocument, mode: 'save' | 'save-as'): Promise<FileResult<SavedView>>
  renameDocument?(name: string): Promise<FileResult<RenameView>>
  confirmClose?(): Promise<CloseChoice>
  onCommand(handler: (command: DesktopCommand) => void): () => void
  ready(): void
  respondToClose(allow: boolean): void
}

export const channels = {
  current: 'document:current',
  new: 'document:new',
  open: 'document:open',
  openPath: 'document:open-path',
  setTheme: 'window:set-theme',
  save: 'document:save',
  rename: 'document:rename',
  confirmClose: 'document:confirm-close',
  command: 'document:command',
  close: 'document:close',
  ready: 'document:ready',
} as const

declare global {
  interface Window {
    canvasDesktop: DesktopApi
  }
}
