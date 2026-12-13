import { app, BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { join } from 'node:path'

export function canonicalCanvasPath(path: string): Promise<string> {
  return realpath(path)
}

export function canvasKey(path: string): string {
  return path.toLowerCase()
}

export const TITLEBAR_HEIGHT = 52

export function titleBarOverlayForTheme(mode: 'light' | 'dark') {
  return mode === 'dark'
    ? { color: '#201d1a', symbolColor: '#e6e0ce', height: TITLEBAR_HEIGHT }
    : { color: '#f3f0db', symbolColor: '#594733', height: TITLEBAR_HEIGHT }
}

export function makeWindow(): BrowserWindow {
  const iconPath = join(__dirname, '../../build/icon.ico')
  const useCustomTitleBar = process.platform === 'win32'
  return new BrowserWindow({
    title: 'Basalt',
    width: 1440,
    height: 900,
    minWidth: 660,
    minHeight: 470,
    enableLargerThanScreen: Boolean(process.env.CI),
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#e3e0ca',
    ...(useCustomTitleBar ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: titleBarOverlayForTheme('light'),
    } : {}),
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })
}

export async function showWindow(window: BrowserWindow): Promise<BrowserWindow> {
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    await window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    await window.loadFile(join(__dirname, '../renderer/index.html'))
  }
  window.show()
  return window
}

export function focusWindow(window: BrowserWindow): BrowserWindow {
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
  return window
}
