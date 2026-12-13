import { win32 } from 'node:path'

export function canvasPathFromArgs(argv: readonly string[], cwd: string): string | null {
  const path = argv.slice(1).find((arg) => !arg.startsWith('-') && win32.extname(arg).toLowerCase() === '.cnv')
  return path ? win32.resolve(cwd, path) : null
}
