import { _electron as electron } from 'playwright'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createEmptyCanvas, encodeCanvas } from '../../src/domain/canvas'
import type { CanvasDocument } from '../../src/domain/canvas'

const require = createRequire(resolve('package.json'))

export async function temporaryCanvas(document: CanvasDocument = createEmptyCanvas()) {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-e2e-'))
  const profile = join(dir, 'profile')
  const path = join(dir, 'Fluxo ágil.cnv')
  await mkdir(profile)
  await writeFile(path, encodeCanvas(document))
  const executablePath = process.env.CANVAS_TEST_EXECUTABLE
  const resolvedElectron = executablePath ?? (require('electron') as string)
  const ciGpuSwitches = process.env.CI
    ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : []
  const launch = (file: string | null = path, switches: string[] = []) => electron.launch({
    executablePath: resolvedElectron,
    args: [...(executablePath ? [] : [resolve('out/main/index.js')]), '--user-data-dir=' + profile, ...ciGpuSwitches, ...switches, ...(file ? [file] : [])],
  })
  return { dir, path, launch, dispose: () => rm(dir, { recursive: true, force: true }) }
}

export async function canvasCoordinates(page: import('@playwright/test').Page) {
  return page.getByTestId('canvas-surface').evaluate((canvas) => {
    const { x, y, width, height } = canvas.getBoundingClientRect()
    return { x, y, width, height, centerX: Number(canvas.dataset.cameraX), centerY: Number(canvas.dataset.cameraY),
      zoom: Number(canvas.dataset.cameraZoom) }
  })
}

export async function canvasPoint(page: import('@playwright/test').Page, point: { x: number; y: number }) {
  const view = await canvasCoordinates(page)
  return { x: view.x + view.width / 2 + (point.x - view.centerX) * view.zoom,
    y: view.y + view.height / 2 + (point.y - view.centerY) * view.zoom }
}
