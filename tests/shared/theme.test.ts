import {
  DEFAULT_THEME_ID,
  getThemePreset,
  isThemeId,
  resolveThemeId,
  THEME_IDS,
  THEME_PRESETS
} from '@shared/theme'
import { describe, expect, it } from 'vitest'

describe('theme', () => {
  it('defines metadata with valid hex colors for every theme id', () => {
    expect(THEME_PRESETS.map(preset => preset.id)).toEqual([...THEME_IDS])
    for (const preset of THEME_PRESETS) {
      expect(preset.background).toMatch(/^#[0-9a-f]{6}$/i)
      expect(preset.sidebar).toMatch(/^#[0-9a-f]{6}$/i)
      expect(preset.primary).toMatch(/^#[0-9a-f]{6}$/i)
      expect(preset.name.length).toBeGreaterThan(0)
    }
  })

  it('validates theme ids strictly', () => {
    for (const id of THEME_IDS) {
      expect(isThemeId(id)).toBe(true)
    }
    expect(isThemeId('pink')).toBe(false)
    expect(isThemeId('')).toBe(false)
    expect(isThemeId(null)).toBe(false)
    expect(isThemeId(undefined)).toBe(false)
    expect(isThemeId(123)).toBe(false)
  })

  it('falls back to default titanium theme for unknown values', () => {
    expect(DEFAULT_THEME_ID).toBe('titanium')
    expect(resolveThemeId('steel')).toBe('steel')
    expect(resolveThemeId('pink')).toBe('titanium')
    expect(resolveThemeId(undefined)).toBe('titanium')
  })

  it('returns matching preset metadata and defaults to titanium', () => {
    expect(getThemePreset()).toEqual(getThemePreset('titanium'))
    expect(getThemePreset('amber').primary).toBe('#d99b43')
    expect(getThemePreset('titanium').background).toBe('#161618')
  })
})
