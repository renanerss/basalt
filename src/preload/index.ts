import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { channels } from '../shared/desktop'
import type { DesktopApi, DesktopCommand } from '../shared/desktop'

const desktop: DesktopApi = {
  currentDocument: () => ipcRenderer.invoke(channels.current),
  newDocument: () => ipcRenderer.invoke(channels.new),
  openDocument: () => ipcRenderer.invoke(channels.open),
  openDocumentPath: (path) => ipcRenderer.invoke(channels.openPath, path),
  filePath: (file) => webUtils.getPathForFile(file),
  setWindowTheme: (mode) => { ipcRenderer.send(channels.setTheme, mode) },
  saveDocument: (document, mode) => ipcRenderer.invoke(channels.save, document, mode),
  renameDocument: (name) => ipcRenderer.invoke(channels.rename, name),
  confirmClose: () => ipcRenderer.invoke(channels.confirmClose),
  onCommand(handler) {
    const callback = (_event: Electron.IpcRendererEvent, command: DesktopCommand) => handler(command)
    ipcRenderer.on(channels.command, callback)
    return () => { ipcRenderer.removeListener(channels.command, callback) }
  },
  ready: () => { ipcRenderer.send(channels.ready) },
  respondToClose: (allow) => { ipcRenderer.send(channels.close, allow) },
}
contextBridge.exposeInMainWorld('canvasDesktop', desktop)
