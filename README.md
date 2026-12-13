<p align="center">
  <img src="site/assets/logo-title.png" alt="Basalt — Canvas Offline" width="380" />
</p>

<p align="center">
  <strong>Local-first infinite canvas editor for Windows.</strong><br />
  Sticky notes, shapes, connectors, freehand drawing, frames, images, and multiple Kanban boards in plain <code>.cnv</code> files.
</p>

<p align="center">
  <a href="https://github.com/renanerss/basalt/releases/latest">Download for Windows (.exe)</a> ·
  <a href="https://renanerss.github.io/basalt/">Website</a> ·
  <a href="docs/cnv-format.md">.cnv File Format</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

---

![Basalt Light Theme](site/assets/screenshots/basalt-light.png)

![Basalt Dark Theme](site/assets/screenshots/basalt-dark.png)

## Overview

Basalt is an offline desktop infinite canvas built with Electron, React, TypeScript, and PixiJS. Each `.cnv` file on disk represents one self-contained workspace that opens directly in its own window, with no account, cloud sync requirement, or background telemetry.

> **Language note (`v0.1.0`):** The desktop interface currently ships in Brazilian Portuguese (`pt-BR`). Multi-language UI support (`en` / `pt-BR`) is planned for an upcoming release.

## Key Features

- **Mixed-media canvas:** Combine sticky notes, rectangles and ellipses with inline text, anchored connectors, freehand pressure-sensitive strokes, local images (`PNG`, `JPEG`, `WebP`), grouping frames, and freeform text on the same board.
- **Native Kanban objects:** Drop one or several independent Kanban boards anywhere on the canvas. Drag cards across columns inline without leaving the spatial view.
- **Plain UTF-8 `.cnv` files:** Every document is readable JSON validated on load and written atomically with SHA-256 verification and conflict recovery. See [`docs/cnv-format.md`](docs/cnv-format.md).
- **Light & Dark themes:** Warm parchment palette for daylight work and a low-glare dark stone theme for night sessions, with semantic surface colors that preserve contrast across both modes.
- **60 FPS WebGL rendering:** Spatial indexing via `rbush` and PixiJS batching keep panning, zooming, and connected-object dragging responsive on large scenes.

## Download & Installation (Windows)

Grab the latest `Basalt Setup x.y.z.exe` installer (Windows 10/11 x64) from [**GitHub Releases**](https://github.com/renanerss/basalt/releases/latest).

The installer associates the `.cnv` file extension with Basalt so double-clicking any `.cnv` file opens it directly. Because community builds are not signed with a paid EV certificate, Windows SmartScreen may show an "Unrecognized app" prompt on first install (`More info` → `Run anyway`). Every release includes `SHA256SUMS.txt` so you can verify the binary hash.

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `V` / `H` | Select tool / Hand pan tool (or hold `Space`) |
| `T` / `N` | Free text / Sticky note |
| `R` / `O` | Rectangle / Ellipse |
| `A` / `P` | Anchored arrow connector / Freehand pen |
| `K` / `F` / `I` | Kanban board / Frame / Insert local image |
| `Ctrl+C` / `Ctrl+V` / `Ctrl+D` | Copy, paste (objects or clipboard images), duplicate |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+0` / `Ctrl+1` | Reset zoom to 100% / Fit entire scene |
| `Ctrl+S` | Save `.cnv` document |

## Development Quickstart

### Prerequisites

- Windows 10 or 11 (x64)
- Node.js `24.x` (`>=24 <25`)

### Commands

```bash
npm ci
npm run dev          # Start Electron + Vite in watch mode
npm run typecheck    # Run TypeScript compiler checks
npm run test:unit    # Run Vitest unit suite
npm run build        # Build main, preload, and renderer bundles
npm run test:e2e     # Run Playwright Electron end-to-end suite
npm run dist:win     # Package Windows NSIS x64 installer into dist/
```

## Project Layout

- `src/domain/` — `.cnv` document schema, strict JSON decoder/validator, undo/redo command history, frame parenting, and Kanban state transitions.
- `src/canvas/` — Camera projection, `rbush` spatial index, connector routing, freehand stroke outlining, and PixiJS scene renderer.
- `src/main/` — Electron main process, multi-window document lifecycle, file dialogs, and atomic `.cnv` persistence.
- `src/preload/` — Context-isolated IPC bridge exposed to the renderer.
- `src/renderer/` — React workspace shell, toolbar, contextual inspector, inline editors, Kanban overlay, and theme tokens.
- `site/` — Static zero-build website deployed to GitHub Pages.

## License

Released under the [MIT License](LICENSE). Bundled UI and canvas fonts (`Figtree`, `Plus Jakarta Sans`, `Shantell Sans`, and `Fira Code`) are distributed under the SIL Open Font License 1.1 (`src/renderer/public/licenses/`).
