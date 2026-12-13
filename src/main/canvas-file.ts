import { constants } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { copyFile, link, mkdtemp, open, readFile, rename, rmdir, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { decodeCanvas, encodeCanvas, imageMime, type CanvasDocument } from '../domain/canvas'
import type { FileResult } from '../shared/desktop'

type Replace = (source: string, destination: string, backup: string) => Promise<void>
type Fingerprint = { fingerprint: string }

function fingerprint(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

function validMedia(document: CanvasDocument): boolean {
  if (document.version === 1) return true
  return Object.values(document.entities).every((entity) => {
    if (entity.kind !== 'image') return true
    const bytes = Buffer.from(entity.data, 'base64')
    return bytes.toString('base64') === entity.data && imageMime(bytes) === entity.mime && fingerprint(bytes) === entity.sha256
  })
}

function errorCode(error: unknown) {
  return (error as NodeJS.ErrnoException | null)?.code
}

export async function fileFingerprint(path: string): Promise<string | null> {
  try {
    return fingerprint(await readFile(path))
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return null
    throw error
  }
}

export async function readCanvasFile(path: string): Promise<FileResult<{ document: CanvasDocument; fingerprint: string }>> {
  try {
    const bytes = await readFile(path)
    const decoded = decodeCanvas(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (decoded.ok && !validMedia(decoded.document)) return { ok: false, code: 'invalid-canvas' }
    return decoded.ok ? { ok: true, value: { document: decoded.document, fingerprint: fingerprint(bytes) } } : decoded
  } catch {
    return { ok: false, code: 'io' }
  }
}

async function syncFile(path: string) {
  const handle = await open(path, 'r+')
  try { await handle.sync() } finally { await handle.close() }
}

async function publishNew(source: string, path: string, createLink: typeof link) {
  try {
    await createLink(source, path)
  } catch (error) {
    const code = errorCode(error)
    if (!code || !['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EINVAL', 'EXDEV'].includes(code)) throw error
    await copyFile(source, path, constants.COPYFILE_EXCL)
    await syncFile(path)
  }
}

const replaceWithBackup: Replace = async (source, destination, backup) => {
  try {
    await link(destination, backup)
  } catch (error) {
    const code = errorCode(error)
    if (!code || !['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EINVAL', 'EXDEV'].includes(code)) throw error
    await copyFile(destination, backup, constants.COPYFILE_EXCL)
    await syncFile(backup)
  }
  await rename(source, destination)
}

async function replaceExisting(
  temp: string, path: string, baseline: string, next: string, replace: Replace,
): Promise<FileResult<Fingerprint>> {
  const recoveryDirectory = await mkdtemp(join(dirname(path), '.cnv-recovery-'))
  const backup = join(recoveryDirectory, 'Original.cnv')
  const restore = join(recoveryDirectory, 'Restaurar.tmp')
  const displaced = join(recoveryDirectory, 'Versão concorrente.cnv')
  try {
    await replace(temp, path, backup)
    const previous = await fileFingerprint(backup)
    const current = await fileFingerprint(path)
    if (previous === baseline && current === next) {
      await unlink(backup).catch(() => undefined)
      return { ok: true, value: { fingerprint: next } }
    }

    if (previous !== null && current === next) {
      // Keep the original backup until restoration has succeeded and the displaced bytes are known.
      await copyFile(backup, restore, constants.COPYFILE_EXCL)
      await syncFile(restore)
      await replace(restore, path, displaced)
      if (await fileFingerprint(displaced) === next && await fileFingerprint(path) === previous) {
        await unlink(displaced).catch(() => undefined)
        await unlink(backup).catch(() => undefined)
        return { ok: false, code: 'conflict' }
      }
    }
    return { ok: false, code: 'conflict', recoveryDirectory }
  } catch {
    const previous = await fileFingerprint(backup).catch(() => undefined)
    if (previous === null) return { ok: false, code: 'io' }
    if (await fileFingerprint(path).catch(() => undefined) === null) {
      await publishNew(backup, path, link).catch(() => undefined)
    }
    return { ok: false, code: 'io', recoveryDirectory }
  } finally {
    await unlink(restore).catch(() => undefined)
    await rmdir(recoveryDirectory).catch(() => undefined)
  }
}

export async function writeCanvasFile(
  path: string,
  document: CanvasDocument,
  baseline: string | null,
  replace = replaceWithBackup,
  createLink = link,
): Promise<FileResult<Fingerprint>> {
  if (!validMedia(document)) return { ok: false, code: 'invalid-canvas' }
  const temp = join(dirname(path), '.cnv-' + randomUUID() + '.tmp')
  const bytes = Buffer.from(encodeCanvas(document), 'utf8')
  try {
    const handle = await open(temp, 'wx')
    try {
      await handle.writeFile(bytes)
      await handle.sync()
    } finally {
      await handle.close()
    }
    if (await fileFingerprint(path) !== baseline) return { ok: false, code: 'conflict' }
    const next = fingerprint(bytes)
    if (baseline !== null) return await replaceExisting(temp, path, baseline, next, replace)
    await publishNew(temp, path, createLink)
    return { ok: true, value: { fingerprint: next } }
  } catch (error) {
    return { ok: false, code: errorCode(error) === 'EEXIST' ? 'conflict' : 'io' }
  } finally {
    await unlink(temp).catch(() => undefined)
  }
}
