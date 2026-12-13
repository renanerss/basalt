import { link, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createEmptyCanvas, encodeCanvas } from '../../src/domain/canvas'
import { readCanvasFile, writeCanvasFile } from '../../src/main/canvas-file'

const document = createEmptyCanvas()
document.order.push('nota')
document.entities.nota = { id: 'nota', kind: 'note', text: 'Ação 🧪', box: { x: 0, y: 0, width: 160, height: 120 } }

async function withPath(run: (path: string) => Promise<void>) {
  const folder = await mkdtemp(join(tmpdir(), 'kbn-'))
  try {
    await run(join(folder, 'Revisão ágil.cnv'))
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

test('saves a fresh file, rejects collision, and round-trips in UTF-8', async () => withPath(async (path) => {
  expect(await writeCanvasFile(path, document, null)).toMatchObject({ ok: true })
  expect(await writeCanvasFile(path, document, null)).toMatchObject({ ok: false, code: 'conflict' })
  expect(await readCanvasFile(path)).toMatchObject({ ok: true, value: { document } })
}))

test('preserves the previous bytes on rename failure and external conflict', async () => withPath(async (path) => {
  await writeFile(path, encodeCanvas(document))
  const original = await readCanvasFile(path)
  if (!original.ok) throw new Error(original.code)
  const failingRename = vi.fn().mockRejectedValue(new Error('locked'))
  expect(await writeCanvasFile(path, document, original.value.fingerprint, failingRename)).toEqual({ ok: false, code: 'io' })
  expect(failingRename).toHaveBeenCalledOnce()
  expect(await readFile(path, 'utf8')).toBe(encodeCanvas(document))
  const external = encodeCanvas(document).replace('Ação 🧪', 'Alterado fora')
  await writeFile(path, external)
  expect(await writeCanvasFile(path, document, original.value.fingerprint)).toEqual({ ok: false, code: 'conflict' })
  expect(await readFile(path, 'utf8')).toBe(external)
}))

test('keeps unsupported documents untouched', async () => withPath(async (path) => {
  const bytes = JSON.stringify({ ...document, version: 99 })
  await writeFile(path, bytes)
  expect(await readCanvasFile(path)).toEqual({ ok: false, code: 'unsupported-version' })
  expect(await readFile(path, 'utf8')).toBe(bytes)
}))

test('rejects an embedded image with a changed digest', async () => withPath(async (path) => {
  const scene = createEmptyCanvas()
  scene.version = 2
  scene.order.push('image')
  scene.entities.image = { id: 'image', kind: 'image', mime: 'image/png', data: 'iVBORw0KGgo=',
    sha256: '0'.repeat(64), box: { x: 0, y: 0, width: 1, height: 1 } }
  expect(await writeCanvasFile(path, scene, null)).toEqual({ ok: false, code: 'invalid-canvas' })
  await writeFile(path, encodeCanvas(scene))
  expect(await readCanvasFile(path)).toEqual({ ok: false, code: 'invalid-canvas' })
}))

test('publishes a new document without hard links and preserves an existing destination', async () => withPath(async (path) => {
  const noLinks = vi.fn().mockRejectedValue(Object.assign(new Error('No hard links'), { code: 'ENOTSUP' }))
  expect(await writeCanvasFile(path, document, null, undefined, noLinks)).toMatchObject({ ok: true })
  expect(await readCanvasFile(path)).toMatchObject({ ok: true, value: { document } })
  await rm(path)
  const createsExistingFile = vi.fn(async () => {
    await writeFile(path, 'keep these bytes')
    throw Object.assign(new Error('No hard links'), { code: 'ENOTSUP' })
  })
  expect(await writeCanvasFile(path, document, null, undefined, createsExistingFile)).toEqual({ ok: false, code: 'conflict' })
  expect(await readFile(path, 'utf8')).toBe('keep these bytes')
}))

test('preserves an external replacement that lands after checking the fingerprint', async () => withPath(async (path) => {
  await writeFile(path, encodeCanvas(document))
  const original = await readCanvasFile(path)
  if (!original.ok) throw new Error(original.code)
  const outside = encodeCanvas(document).replace('Ação 🧪', 'Editado por outro programa')
  let raced = false
  const replace = async (source: string, target: string, backup?: string) => {
    if (!raced) {
      raced = true
      const external = target + '.external'
      await writeFile(external, outside)
      await rename(external, target)
    }
    if (backup) await link(target, backup)
    await rename(source, target)
  }
  expect(await writeCanvasFile(path, createEmptyCanvas(), original.value.fingerprint, replace))
    .toEqual({ ok: false, code: 'conflict' })
  expect(await readFile(path, 'utf8')).toBe(outside)
}))

test('retains both external versions if a second write races with restoration', async () => withPath(async (path) => {
  await writeFile(path, encodeCanvas(document))
  const original = await readCanvasFile(path)
  if (!original.ok) throw new Error(original.code)
  const externalVersions = ['Primeira revisão externa', 'Segunda revisão externa'].map((text) =>
    encodeCanvas(document).replace('Ação 🧪', text))
  let attempt = 0
  const replace = async (source: string, target: string, backup: string) => {
    await writeFile(target, externalVersions[attempt++])
    await link(target, backup)
    await rename(source, target)
  }
  const result = await writeCanvasFile(path, createEmptyCanvas(), original.value.fingerprint, replace)
  if (result.ok || !result.recoveryDirectory) throw new Error('Recovery copies are missing')
  expect(result.code).toBe('conflict')
  expect(await readFile(path, 'utf8')).toBe(externalVersions[0])
  expect(await readFile(join(result.recoveryDirectory, 'Original.cnv'), 'utf8')).toBe(externalVersions[0])
  expect(await readFile(join(result.recoveryDirectory, 'Versão concorrente.cnv'), 'utf8')).toBe(externalVersions[1])
}))
