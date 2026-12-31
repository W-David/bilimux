import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => '/mock-app',
    getPath: () => '/mock-user-data'
  }
}))

vi.mock('@main/core/Logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}))

import { assertAllowedPath, isPathInside } from '@main/utils/allowed-path'

describe('isPathInside', () => {
  const root = path.resolve('/data/out')

  it('accepts the root itself and nested child paths', () => {
    expect(isPathInside(root, root)).toBe(true)
    expect(isPathInside(path.join(root, 'video.mp4'), root)).toBe(true)
    expect(isPathInside(path.join(root, 'series', 'ep1.mp4'), root)).toBe(true)
  })

  it('blocks traversal outside root and sibling prefix collisions', () => {
    expect(isPathInside(path.join(root, '..', 'secret.txt'), root)).toBe(false)
    expect(isPathInside(path.resolve('/data/output/video.mp4'), root)).toBe(false)
    expect(isPathInside(path.resolve('/data/out-backup/file.mp4'), root)).toBe(false)
  })
})

describe('assertAllowedPath', () => {
  const roots = [path.resolve('/data/convert'), path.resolve('/data/download')]

  it('returns resolved path when target is within any allowed root', () => {
    const target = path.join(roots[1], 'folder', 'movie.mp4')
    expect(assertAllowedPath(target, roots)).toBe(path.resolve(target))
  })

  it('rejects empty, whitespace, traversal, and sibling-prefix paths', () => {
    expect(() => assertAllowedPath('', roots)).toThrow('无效')
    expect(() => assertAllowedPath('   ', roots)).toThrow('无效')
    expect(() => assertAllowedPath(path.join(roots[0], '..', 'etc', 'passwd'), roots)).toThrow('不在允许范围内')
    expect(() => assertAllowedPath(path.resolve('/data/convert2/file.mp4'), roots)).toThrow('不在允许范围内')
  })
})
