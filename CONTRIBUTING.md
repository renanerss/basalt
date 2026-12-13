# Contributing to Basalt

Thanks for taking the time to look into Basalt's source code. Contributions that fix bugs, improve accessibility or performance, or keep the `.cnv` format reliable are welcome.

## Local Setup

1. Install **Node.js 24.x** on Windows 10/11 (x64).
2. Install dependencies:
   ```bash
   npm ci
   ```
3. Launch the desktop app in development mode:
   ```bash
   npm run dev
   ```

## Architecture Guidelines

- **Domain purity (`src/domain/`):** Document state transitions, `.cnv` serialization, and history commands must remain pure TypeScript modules without Electron or DOM dependencies so they stay fast to test under Vitest.
- **Backward compatibility for `.cnv`:** Existing `version: 1` and `version: 2` `.cnv` files must continue decoding cleanly. Any schema addition should be covered by unit tests in `tests/unit/canvas-format.test.ts` and documented in [`docs/cnv-format.md`](docs/cnv-format.md).
- **Context isolation:** Keep `nodeIntegration: false`, `contextIsolation: true`, and `sandbox: true` on all `BrowserWindow` instances. Expose only explicit, typed IPC methods in `src/preload/index.ts` and `src/shared/desktop.ts`.

## Verification Before Opening a Pull Request

Run the verification suite locally before submitting changes:

```bash
npm run typecheck
npm run test:unit
npm run build
npm run test:e2e
```

Note that `npm run test:e2e` runs against the compiled `out/` bundle produced by `npm run build`, exercising real Electron windows and `.cnv` round-trip persistence offline.

## Website (`site/`)

The landing page inside `site/` is plain static HTML, CSS, and JavaScript with zero build step. You can preview it with any static file server (for example `npx serve site`).

## License

By contributing to Basalt, you agree that your contributions will be licensed under the [MIT License](LICENSE).
