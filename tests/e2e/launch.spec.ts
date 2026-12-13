import { expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron } from 'playwright'

test('focuses equivalent paths and opens separate documents in separate windows', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-launch-'))
  const profile = join(dir, 'profile')
  await mkdir(profile)
  const first = join(dir, 'Fluxo ágil.CNV')
  const second = join(dir, 'Pessoal.cnv')
  const fixture = JSON.stringify({ format: 'cnv', version: 1, order: [], entities: {} })
  await Promise.all([writeFile(first, fixture), writeFile(second, fixture)])
  const executablePath = process.env.CANVAS_TEST_EXECUTABLE
  const args = [...(executablePath ? [] : [resolve('out/main/index.js')]), '--user-data-dir=' + profile]
  const app = await electron.launch({ executablePath: executablePath ?? resolve("node_modules/electron/dist/electron.exe"), args: [...args, first] })
  try {
    await expect(await app.firstWindow()).toHaveTitle(/Fluxo ágil\.CNV/)
    await expectNavigable(await app.firstWindow())
    const executable = await app.evaluate(() => process.execPath)
    const forward = (path: string) => new Promise<void>((resolve, reject) => {
      const child = spawn(executable, [...args, path], { stdio: 'ignore', windowsHide: true })
      child.once('error', reject)
      child.once('exit', (code) => code === 0 ? resolve() : reject(new Error('Second launch: ' + code)))
    })
    await forward(first.toUpperCase())
    await expect.poll(() => app.windows().length).toBe(1)
    await forward(second)
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(2)
    await expect.poll(() => Promise.all(app.windows().map((page) => page.title()))).toEqual(
      expect.arrayContaining([expect.stringMatching(/Fluxo ágil\.CNV/), expect.stringMatching(/Pessoal\.cnv/)]),
    )
  } finally {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  }
})

async function expectNavigable(page: import('@playwright/test').Page) {
  const surface = page.locator('canvas[data-testid="canvas-surface"]')
  await expect(surface).toHaveAttribute('data-renderer', 'webgl')
  const bounds = (await surface.boundingBox())!
  expect(bounds.width * bounds.height).toBeGreaterThan(0)
  await expect(page.getByTestId('zoom')).toHaveText('100%')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.wheel(0, -100)
  await expect(page.getByTestId('zoom')).not.toHaveText('100%')
  const before = await surface.getAttribute('data-camera-x')
  await surface.evaluate((canvas) => {
    const target = canvas as HTMLCanvasElement & { __nextFrame?: Promise<number> }
    target.__nextFrame = new Promise<number>((resolve) => {
      const timeout = setTimeout(() => resolve(0), 650)
      canvas.addEventListener('canvas:frame', (event) => {
        clearTimeout(timeout)
        resolve((event as CustomEvent<number>).detail)
      }, { once: true })
    })
  })
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(bounds.x + bounds.width / 2 + 80, bounds.y + bounds.height / 2)
  await page.mouse.up({ button: 'middle' })
  await expect(surface).not.toHaveAttribute('data-camera-x', before!)
  expect(await surface.evaluate((canvas) => (canvas as HTMLCanvasElement & { __nextFrame: Promise<number> }).__nextFrame)).toBeGreaterThan(0)
}

test('opens a new empty canvas without a file argument', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'canvas-new-'))
  const executablePath = process.env.CANVAS_TEST_EXECUTABLE
  const args = [...(executablePath ? [] : [resolve('out/main/index.js')]), '--user-data-dir=' + dir]
  const app = await electron.launch({ executablePath: executablePath ?? resolve("node_modules/electron/dist/electron.exe"), args })
  try {
    const page = await app.firstWindow()
    await expect(page).toHaveTitle(/Sem título/)
    expect(await page.evaluate(async () => window.canvasDesktop.currentDocument())).toMatchObject({
      ok: true, value: { document: { order: [], entities: {} }, fileName: null },
    })
    await expectNavigable(page)
  } finally {
    await app.close()
    await rm(dir, { recursive: true, force: true })
  }
})
