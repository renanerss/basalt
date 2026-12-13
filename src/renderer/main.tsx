import { createRoot } from 'react-dom/client'
import { CanvasWorkspace } from './CanvasWorkspace'
import { installTheme, readThemePreference } from './theme/tokens'
import './theme/fonts.css'
import './styles.css'

installTheme(document.documentElement, readThemePreference())
const root = createRoot(document.getElementById('root')!)
root.render(<p className="startup">Abrindo canvas…</p>)
const api = window.canvasDesktop

function showLoadError() {
  root.render(<p role="alert">Não foi possível abrir o canvas.</p>)
  api.onCommand((command) => { if (command === 'request-close') api.respondToClose(true) })
  api.ready()
}

void api.currentDocument().then((result) => {
  if (result.ok) root.render(<CanvasWorkspace initial={result.value} />)
  else showLoadError()
}, showLoadError)
