import { app, BrowserWindow, Menu } from 'electron'
import { chooseOpen, newDocument, openOrFocusCanvas, registerDocumentIpc, sendCommand } from './documents'
import { canvasPathFromArgs } from './open-path'

const profile = app.commandLine.getSwitchValue('user-data-dir')
if (profile) app.setPath('userData', profile)
const requested = canvasPathFromArgs(process.argv, process.cwd())

if (!app.requestSingleInstanceLock({ path: requested })) {
  app.quit()
} else {
  app.on('second-instance', (_event, commandLine, workingDirectory, forwarded) => {
    const data = forwarded as { path?: unknown } | null
    const path = typeof data?.path === 'string' ? data.path : canvasPathFromArgs(commandLine, workingDirectory)
    void app.whenReady().then(async () => {
      if (path) await openOrFocusCanvas(path)
      else {
        const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
        window?.focus()
      }
    })
  })
  void app.whenReady().then(async () => {
    registerDocumentIpc()
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: 'Arquivo',
        submenu: [
          { label: 'Novo canvas', accelerator: 'Ctrl+Shift+N', registerAccelerator: false, click: () => { void newDocument() } },
          { label: 'Abrir canvas…', accelerator: 'Ctrl+O', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) void chooseOpen(window) } },
          { type: 'separator' },
          { label: 'Salvar', accelerator: 'Ctrl+S', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'save') } },
          { label: 'Salvar como…', accelerator: 'Ctrl+Shift+S', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'save-as') } },
          { type: 'separator' },
          { label: 'Fechar janela', role: 'close' },
        ],
      },
      {
        label: 'Editar',
        submenu: [
          { label: 'Desfazer', accelerator: 'Ctrl+Z', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'undo') } },
          { label: 'Refazer', accelerator: 'Ctrl+Y', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'redo') } },
          { type: 'separator' },
          { label: 'Copiar', accelerator: 'Ctrl+C', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'copy') } },
          { label: 'Colar', accelerator: 'Ctrl+V', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'paste') } },
          { label: 'Duplicar', accelerator: 'Ctrl+D', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'duplicate') } },
          { label: 'Selecionar tudo', accelerator: 'Ctrl+A', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'select-all') } },
          { type: 'separator' },
          { label: 'Excluir', accelerator: 'Delete', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'delete') } },
        ],
      },
      {
        label: 'Exibir',
        submenu: [
          { label: 'Aumentar zoom', accelerator: 'Ctrl+=', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'zoom-in') } },
          { label: 'Reduzir zoom', accelerator: 'Ctrl+-', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'zoom-out') } },
          { label: 'Zoom 100%', accelerator: 'Ctrl+0', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'zoom-reset') } },
          { label: 'Enquadrar cena', accelerator: 'Ctrl+1', registerAccelerator: false, click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'zoom-fit') } },
          { type: 'separator' },
          { label: 'Alternar tema claro/escuro', click: (_item, window) => { if (window instanceof BrowserWindow) sendCommand(window, 'toggle-theme') } },
        ],
      },
    ]))
    if (requested) await openOrFocusCanvas(requested)
    else await newDocument()
  })
  app.on('window-all-closed', () => app.quit())
}
