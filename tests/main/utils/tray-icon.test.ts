import { isMacTrayTemplate, resolveTrayIconFileName } from '@main/utils/tray-icon'
import { describe, expect, it } from 'vitest'

describe('tray-icon', () => {
  it('identifies macOS as template tray icon platform', () => {
    expect(isMacTrayTemplate('darwin')).toBe(true)
    expect(isMacTrayTemplate('win32')).toBe(false)
    expect(isMacTrayTemplate('linux')).toBe(false)
  })

  it('always resolves trayTemplate.png on macOS regardless of theme', () => {
    expect(resolveTrayIconFileName('darwin', true)).toBe('trayTemplate.png')
    expect(resolveTrayIconFileName('darwin', false)).toBe('trayTemplate.png')
  })

  it('switches between light and dark monochrome icons on Windows and Linux', () => {
    expect(resolveTrayIconFileName('win32', true)).toBe('tray-light.png')
    expect(resolveTrayIconFileName('win32', false)).toBe('tray-dark.png')
    expect(resolveTrayIconFileName('linux', true)).toBe('tray-light.png')
    expect(resolveTrayIconFileName('linux', false)).toBe('tray-dark.png')
  })
})
