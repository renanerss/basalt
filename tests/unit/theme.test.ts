import { describe, expect, it } from 'vitest'
import {
  darkColors,
  getThemeColors,
  installTheme,
  lightColors,
  readThemePreference,
  writeThemePreference,
} from '../../src/renderer/theme/tokens'

describe('Basalt theme tokens', () => {
  it('defines matching darkColors without pure white or pure black glare', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(lightColors).sort())
    for (const value of Object.values(darkColors)) {
      expect(value.toLowerCase()).not.toBe('#ffffff')
      expect(value.toLowerCase()).not.toBe('#000000')
    }
    expect(getThemeColors('dark').paper).toBe('#181614')
    expect(getThemeColors('dark').text).toBe('#e6e0ce')
  })

  it('installs CSS variables and data-theme attribute on root', () => {
    const vars = new Map<string, string>()
    const attrs = new Map<string, string>()
    const fakeRoot = {
      style: { setProperty: (k: string, v: string) => vars.set(k, v) },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    } as unknown as HTMLElement

    installTheme(fakeRoot, 'dark')
    expect(attrs.get('data-theme')).toBe('dark')
    expect(vars.get('--paper')).toBe('#181614')
    expect(vars.get('--panel')).toBe('#24211d')
  })

  it('persists theme preference safely', () => {
    const store = new Map<string, string>()
    expect(readThemePreference({ getItem: (k) => store.get(k) ?? null })).toBe('light')
    writeThemePreference('dark', { setItem: (k, v) => { store.set(k, v) } })
    expect(readThemePreference({ getItem: (k) => store.get(k) ?? null })).toBe('dark')
  })

  it('writes to basalt:theme and falls back to legacy canvas-offline:theme', () => {
    const store = new Map<string, string>([['canvas-offline:theme', 'dark']])
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
    }
    expect(readThemePreference(storage)).toBe('dark')
    writeThemePreference('light', storage)
    expect(store.get('basalt:theme')).toBe('light')
    expect(readThemePreference(storage)).toBe('light')
  })
})
