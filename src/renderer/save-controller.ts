import type { CanvasDocument } from '../domain/canvas'
import type { DesktopApi, DocumentView, SaveStatus } from '../shared/desktop'

export interface SaveController {
  changed(document: CanvasDocument): void
  renamed(fileName: string | null): void
  flush(): Promise<boolean>
  saveAs(): Promise<boolean>
  prepareClose(): Promise<boolean>
  needsSave(): boolean
  dispose(): void
}

const AUTOSAVE_DELAY = 400

export function createSaveController(
  api: Pick<DesktopApi, 'saveDocument'> & Partial<Pick<DesktopApi, 'confirmClose'>>,
  initial: DocumentView,
  onStatus: (status: SaveStatus) => void,
): SaveController {
  let document = initial.document
  let fileName = initial.fileName
  let revision = 0
  let savedRevision = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  let pending = 0
  let tail = Promise.resolve(true)
  const needsSave = () => revision !== savedRevision

  function report(state: SaveStatus['state'], error?: SaveStatus['error'], recoveryDirectory?: string) {
    if (disposed) return
    onStatus({ state, fileName, ...(error && { error }), ...(recoveryDirectory && { recoveryDirectory }) })
  }

  function schedule() {
    clearTimeout(timer)
    if (disposed || !fileName || !needsSave()) return
    timer = setTimeout(() => { void queue('save', false) }, AUTOSAVE_DELAY)
  }

  function queue(mode: 'save' | 'save-as', explicit: boolean): Promise<boolean> {
    clearTimeout(timer)
    pending += 1
    tail = tail.then(async () => {
      if (disposed) return false
      if (mode === 'save' && !needsSave() && (fileName || !explicit)) return true
      let nextMode = mode
      do {
        const savingRevision = revision
        report('saving')
        const result = await api.saveDocument(document, nextMode).catch(() => ({ ok: false, code: 'io', recoveryDirectory: undefined }) as const)
        if (!result.ok) {
          if (result.code === 'cancelled') report(fileName && !needsSave() ? 'saved' : 'unsaved')
          else report('error', result.code, result.recoveryDirectory)
          return false
        }
        fileName = result.value.fileName
        savedRevision = savingRevision
        nextMode = 'save'
      } while (explicit && needsSave() && !disposed)

      report(needsSave() ? 'unsaved' : 'saved')
      schedule()
      return true
    }, () => false).finally(() => { pending -= 1 })
    return tail
  }

  return {
    changed(next) {
      document = next
      revision += 1
      report('unsaved')
      schedule()
    },
    renamed(nextFileName) {
      fileName = nextFileName
      report(fileName && !needsSave() ? 'saved' : 'unsaved')
    },
    flush: () => queue('save', true),
    saveAs: () => queue('save-as', true),
    async prepareClose() {
      if (pending > 0 && !await tail) return false
      if (!needsSave()) return true
      if (fileName) return queue('save', true)
      if (!api.confirmClose) return queue('save', true)
      const choice = await api.confirmClose()
      if (choice === 'discard') return true
      if (choice === 'cancel') return false
      return queue('save', true)
    },
    needsSave,
    dispose() {
      disposed = true
      clearTimeout(timer)
    },
  }
}
