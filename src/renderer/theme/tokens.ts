import type { SurfaceColor } from '../../domain/canvas'

export type ThemeMode = 'light' | 'dark'

export const lightColors = {
  paper: '#e3e0ca',
  panel: '#fffada',
  base: '#f3f0db',
  line: '#d0cab1',
  controlBorder: '#8a7d64',
  hover: '#ece6cb',
  cocoa: '#544d44',
  cocoaHover: '#6b6051',
  espresso: '#352e2a',
  text: '#594733',
  muted: '#6e614f',
  honey: '#f5c85f',
  honeyInk: '#594028',
  focus: '#9e4b00',
  success: '#3d7133',
  danger: '#963b2c',
  shadow: '#74604238',
  scrim: '#352e2a99',
  grid: '#c6bea1',
  note: '#f6df98',
  rectangle: '#84b2b0',
  ellipse: '#aebdcc',
  frame: '#f3f0db',
  frameBorder: '#8a7d64',
  link: '#594733',
  selection: '#594028',
  imagePlaceholder: '#d8d1b7',
  kanbanBoard: '#f3f0db',
  kanbanLane: '#eae5ce',
  kanbanCard: '#fffada',
  kanbanDotBlue: '#637990',
  kanbanDotOchre: '#946821',
  kanbanDotSage: '#527a6e',
  kanbanDotRose: '#a46157',
} as const

export type ThemeColors = Record<keyof typeof lightColors, string>

export const darkColors: ThemeColors = {
  paper: '#181614',
  panel: '#24211d',
  base: '#201d1a',
  line: '#38322b',
  controlBorder: '#6b6051',
  hover: '#2e2a25',
  cocoa: '#2b2723',
  cocoaHover: '#3d3730',
  espresso: '#e6e0ce',
  text: '#e6e0ce',
  muted: '#a89f8d',
  honey: '#f5c85f',
  honeyInk: '#231c14',
  focus: '#f5c85f',
  success: '#6ea862',
  danger: '#d96b5a',
  shadow: '#09080766',
  scrim: '#0e0d0cb3',
  grid: '#2f2b26',
  note: '#4a3f20',
  rectangle: '#254645',
  ellipse: '#2e3b4a',
  frame: '#1e1b18',
  frameBorder: '#5a5145',
  link: '#d5ccb8',
  selection: '#f5c85f',
  imagePlaceholder: '#2a2622',
  kanbanBoard: '#201d1a',
  kanbanLane: '#27231f',
  kanbanCard: '#2f2b26',
  kanbanDotBlue: '#7d99b5',
  kanbanDotOchre: '#c9953b',
  kanbanDotSage: '#6fa192',
  kanbanDotRose: '#c97e73',
}

export const colors = lightColors

export const DEFAULT_INK_BY_THEME: Record<ThemeMode, string> = {
  light: '#235b4e',
  dark: '#e6e0ce',
}

export const INK_SWATCHES_BY_THEME: Record<ThemeMode, readonly { color: string; label: string }[]> = {
  light: [
    { color: '#235b4e', label: 'Pinho (Padrão)' },
    { color: '#352e2a', label: 'Basalto' },
    { color: '#c85a48', label: 'Terracota' },
    { color: '#3d7a54', label: 'Musgo' },
    { color: '#3a72ab', label: 'Cobalto' },
    { color: '#9e5c12', label: 'Ocre' },
  ],
  dark: [
    { color: '#e6e0ce', label: 'Creme (Padrão)' },
    { color: '#f5c85f', label: 'Mel' },
    { color: '#e07a68', label: 'Coral' },
    { color: '#6cb382', label: 'Sálvia' },
    { color: '#6ba8e5', label: 'Celeste' },
    { color: '#b4a8f5', label: 'Lavanda' },
  ],
}

export const SURFACE_PALETTE: Record<ThemeMode, Record<SurfaceColor, { fill: string; border: string; label: string }>> = {
  light: {
    amber: { fill: '#f6df98', border: '#c9ad59', label: 'Âmbar' },
    teal: { fill: '#84b2b0', border: '#5c8c8a', label: 'Sálvia' },
    slate: { fill: '#aebdcc', border: '#7f93a8', label: 'Ardósia' },
    coral: { fill: '#f2bfb1', border: '#c48574', label: 'Coral' },
    lavender: { fill: '#cfc6eb', border: '#9c90bf', label: 'Lavanda' },
    sand: { fill: '#ebe5cf', border: '#b8af92', label: 'Areia' },
  },
  dark: {
    amber: { fill: '#4a3f20', border: '#786636', label: 'Âmbar' },
    teal: { fill: '#254645', border: '#417371', label: 'Sálvia' },
    slate: { fill: '#2e3b4a', border: '#50657d', label: 'Ardósia' },
    coral: { fill: '#4d2c26', border: '#824c42', label: 'Coral' },
    lavender: { fill: '#39324d', border: '#615680', label: 'Lavanda' },
    sand: { fill: '#2f2b26', border: '#544d43', label: 'Areia' },
  },
}

export function resolveSurfaceStyle(
  kind: 'note' | 'rectangle' | 'ellipse',
  color: SurfaceColor | undefined,
  mode: ThemeMode,
): { fill: string; border: string; key: SurfaceColor } {
  const key: SurfaceColor = color ?? (kind === 'note' ? 'amber' : kind === 'rectangle' ? 'teal' : 'slate')
  return { ...SURFACE_PALETTE[mode][key], key }
}

export function getThemeColors(mode: ThemeMode): ThemeColors {
  return mode === 'dark' ? darkColors : lightColors
}

const THEME_STORAGE_KEY = 'basalt:theme'
const LEGACY_THEME_STORAGE_KEY = 'canvas-offline:theme'

export function readThemePreference(storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined): ThemeMode {
  try {
    const saved = storage?.getItem(THEME_STORAGE_KEY) ?? storage?.getItem(LEGACY_THEME_STORAGE_KEY)
    return saved === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function writeThemePreference(mode: ThemeMode, storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export const radii = { control: 10, panel: 18, pill: 999, kanban: 16, lane: 12, card: 10 } as const

export const fonts = {
  hand: ['Shantell Sans', 'Segoe Print', 'cursive'],
  sans: ['Figtree', 'Segoe UI', 'sans-serif'],
  body: ['Figtree', 'Segoe UI', 'sans-serif'],
  display: ['Plus Jakarta Sans', 'Segoe UI', 'sans-serif'],
  mono: ['Fira Code', 'Consolas', 'monospace'],
}

export function fontStack(family: string[]) {
  return family.map((name) => name.includes(' ') ? '"' + name + '"' : name).join(', ')
}

export function installTheme(root: HTMLElement, mode: ThemeMode = 'light') {
  root.setAttribute('data-theme', mode)
  for (const [key, color] of Object.entries(getThemeColors(mode))) {
    const suffix = key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())
    root.style.setProperty('--' + suffix, color)
  }
  for (const [key, radius] of Object.entries(radii)) root.style.setProperty('--radius-' + key, radius + 'px')
  for (const [key, family] of Object.entries(fonts)) root.style.setProperty('--font-' + key, fontStack(family))
}

export function loadSceneFonts() {
  const sceneFaces = [
    '500 14px Figtree',
    '600 14px Figtree',
    '700 14px Figtree',
    '700 17px "Plus Jakarta Sans"',
    '500 22px "Shantell Sans"',
    '500 22px "Fira Code"',
  ]
  return Promise.allSettled(sceneFaces.map((face) => document.fonts.load(face)))
}
