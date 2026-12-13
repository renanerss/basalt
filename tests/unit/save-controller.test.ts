import { afterEach, expect, test, vi } from 'vitest'
import { createEmptyCanvas } from '../../src/domain/canvas'
import { createSaveController } from '../../src/renderer/save-controller'
import type { DesktopApi, FileResult, SavedView, SaveStatus } from '../../src/shared/desktop'

const document = createEmptyCanvas()
afterEach(() => vi.useRealTimers())

test('starts the autosave after 400 ms and does not mark a newer revision saved', async () => {
  vi.useFakeTimers()
  const first = Promise.withResolvers<FileResult<SavedView>>()
  const saveDocument = vi.fn<DesktopApi['saveDocument']>()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValue({ ok: true, value: { fileName: 'Teste.cnv' } })
  const statuses: SaveStatus[] = []
  const controller = createSaveController({ saveDocument }, { document, fileName: 'Teste.cnv' }, (status) => statuses.push(status))
  controller.changed(document)
  await vi.advanceTimersByTimeAsync(399)
  expect(saveDocument).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(saveDocument).toHaveBeenCalledTimes(1)
  controller.changed(document)
  first.resolve({ ok: true, value: { fileName: 'Teste.cnv' } })
  await vi.advanceTimersByTimeAsync(0)
  expect(statuses.at(-1)?.state).not.toBe('saved')
  expect(await controller.flush()).toBe(true)
  expect(saveDocument).toHaveBeenCalledTimes(2)
  expect(statuses.at(-1)?.state).toBe('saved')
  controller.dispose()
})

test('keeps edits after a failed save and associates the next successful target', async () => {
  const saveDocument = vi.fn<DesktopApi['saveDocument']>()
    .mockResolvedValueOnce({ ok: false, code: 'in-use' })
    .mockResolvedValueOnce({ ok: true, value: { fileName: 'Cópia.cnv' } })
  const onStatus = vi.fn()
  const controller = createSaveController({ saveDocument }, { document, fileName: null }, onStatus)
  controller.changed(document)
  expect(await controller.flush()).toBe(false)
  expect(controller.needsSave()).toBe(true)
  expect(await controller.saveAs()).toBe(true)
  expect(onStatus).toHaveBeenLastCalledWith({ state: 'saved', fileName: 'Cópia.cnv' })
  expect(controller.needsSave()).toBe(false)
  controller.dispose()
})

test('waits for Save As on close even when the document had no changes', async () => {
  const copying = Promise.withResolvers<FileResult<SavedView>>()
  const invoked = Promise.withResolvers<void>()
  const saveDocument = vi.fn<DesktopApi['saveDocument']>().mockImplementation(() => {
    invoked.resolve()
    return copying.promise
  })
  const controller = createSaveController({ saveDocument }, { document, fileName: 'Original.cnv' }, () => {})
  const operation = controller.saveAs()
  await invoked.promise
  expect(controller.needsSave()).toBe(false)
  let closed = false
  const closing = controller.prepareClose().then((ready) => { closed = ready })
  await Promise.resolve()
  expect(closed).toBe(false)
  copying.resolve({ ok: true, value: { fileName: 'Cópia.cnv' } })
  expect(await operation).toBe(true)
  await closing
  expect(closed).toBe(true)
  expect(saveDocument).toHaveBeenCalledOnce()
  controller.dispose()
})

test('lets an unsaved document close when the user discards changes or stay open when cancelled', async () => {
  const saveDocument = vi.fn<DesktopApi['saveDocument']>().mockResolvedValue({ ok: true, value: { fileName: 'Novo.cnv' } })
  const confirmClose = vi.fn<NonNullable<DesktopApi['confirmClose']>>()
    .mockResolvedValueOnce('cancel')
    .mockResolvedValueOnce('discard')
  const controller = createSaveController({ saveDocument, confirmClose }, { document, fileName: null }, () => {})
  controller.changed({ ...document, order: ['n1'], entities: { n1: { id: 'n1', kind: 'note', box: { x: 0, y: 0, width: 100, height: 80 }, text: 'Teste' } } })
  expect(await controller.prepareClose()).toBe(false)
  expect(await controller.prepareClose()).toBe(true)
  expect(saveDocument).not.toHaveBeenCalled()
  expect(confirmClose).toHaveBeenCalledTimes(2)
  controller.dispose()
})
