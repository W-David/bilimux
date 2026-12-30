import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => os.tmpdir(),
    getPath: () => os.tmpdir()
  },
  net: {
    fetch: vi.fn()
  },
  protocol: {
    registerSchemesAsPrivileged: vi.fn(),
    handle: vi.fn()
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

import type ConfigManager from '@main/core/ConfigManager'
import ImageCache, { detectImageMime, type ImageFetcher } from '@main/core/ImageCache'

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const GIF_BYTES = new Uint8Array(Buffer.from('GIF89a\x01\x00', 'latin1'))
const WEBP_BYTES = new Uint8Array(Buffer.from('RIFF\x10\x00\x00\x00WEBP', 'latin1'))
const AVIF_BYTES = new Uint8Array(Buffer.from('\x00\x00\x00\x1cftypavif', 'latin1'))

function makeConfigManager(cachePath: string): ConfigManager {
  return {
    getStore: () => ({
      'convert-config': { cachePath, outputDir: '', concurrent: 1, replaceExisting: false },
      'download-config': { outputDir: '', concurrent: 1, qn: 80, codec: 'avc' }
    })
  } as unknown as ConfigManager
}

describe('detectImageMime', () => {
  it('detects jpeg, png, gif, webp, and avif headers and rejects invalid bytes', () => {
    expect(detectImageMime(JPEG_BYTES)).toBe('image/jpeg')
    expect(detectImageMime(PNG_BYTES)).toBe('image/png')
    expect(detectImageMime(GIF_BYTES)).toBe('image/gif')
    expect(detectImageMime(WEBP_BYTES)).toBe('image/webp')
    expect(detectImageMime(AVIF_BYTES)).toBe('image/avif')
    expect(detectImageMime(new Uint8Array(Buffer.from('<html>403</html>')))).toBeNull()
    expect(detectImageMime(new Uint8Array([1, 2]))).toBeNull()
  })
})

describe('ImageCache', () => {
  let rootDir: string
  let cacheDir: string
  let biliCacheDir: string

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimux-img-cache-'))
    cacheDir = path.join(rootDir, 'image-cache')
    biliCacheDir = path.join(rootDir, 'bili-cache')
    fs.mkdirSync(biliCacheDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('deduplicates concurrent remote fetches, persists to disk, and serves hits without refetching', async () => {
    const fetcher = vi.fn<ImageFetcher>(async () => {
      await new Promise(resolve => setTimeout(resolve, 20))
      return new Response(new Uint8Array(WEBP_BYTES), { status: 200 })
    })
    const cache = new ImageCache(makeConfigManager(biliCacheDir), { cacheDir, fetcher })
    const remote = 'https://i0.hdslb.com/bfs/archive/demo.jpg@672w.webp'
    const reqUrl = `bilimux-img://remote?u=${encodeURIComponent(remote)}`

    const [r1, r2] = await Promise.all([
      cache.handleRequest(new Request(reqUrl)),
      cache.handleRequest(new Request(reqUrl))
    ])

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(r1.headers.get('Content-Type')).toBe('image/webp')
    expect(r1.headers.get('Cache-Control')).toContain('immutable')

    const r3 = await cache.handleRequest(new Request(reqUrl))
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(r3.status).toBe(200)
    expect(new Uint8Array(await r3.arrayBuffer())).toEqual(WEBP_BYTES)

    const stats = await cache.stats()
    expect(stats.files).toBe(1)
    expect(stats.bytes).toBe(WEBP_BYTES.byteLength)

    await cache.clear()
    expect(await cache.stats()).toEqual({ files: 0, bytes: 0 })
    cache.dispose()
  })

  it('rejects disallowed hosts, non-image bodies, and oversized responses without caching', async () => {
    let mode: 'html' | 'big' = 'html'
    const fetcher = vi.fn<ImageFetcher>(async () => {
      if (mode === 'html') {
        return new Response('<html>error</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
      }
      return new Response(new Uint8Array(16), {
        status: 200,
        headers: { 'Content-Length': String(20 * 1024 * 1024) }
      })
    })
    const cache = new ImageCache(makeConfigManager(biliCacheDir), { cacheDir, fetcher })

    const blocked = await cache.handleRequest(
      new Request(`bilimux-img://remote?u=${encodeURIComponent('https://example.com/evil.jpg')}`)
    )
    expect(blocked.status).toBe(403)
    expect(fetcher).not.toHaveBeenCalled()

    const htmlRes = await cache.handleRequest(
      new Request(`bilimux-img://remote?u=${encodeURIComponent('https://i0.hdslb.com/bfs/archive/bad.jpg')}`)
    )
    expect(htmlRes.status).toBe(502)

    mode = 'big'
    const bigRes = await cache.handleRequest(
      new Request(`bilimux-img://remote?u=${encodeURIComponent('https://i0.hdslb.com/bfs/archive/big.jpg')}`)
    )
    expect(bigRes.status).toBe(502)
    expect(await cache.stats()).toEqual({ files: 0, bytes: 0 })
    cache.dispose()
  })

  it('evicts oldest files by mtime down to 80% of maxBytes', async () => {
    fs.mkdirSync(cacheDir, { recursive: true })
    const makeFile = (name: string, bytes: number, mtimeSec: number): string => {
      const target = path.join(cacheDir, name)
      fs.writeFileSync(target, Buffer.alloc(bytes, 1))
      fs.utimesSync(target, mtimeSec, mtimeSec)
      return target
    }

    const oldFile = makeFile('old', 40, 1000)
    const midFile = makeFile('mid', 40, 2000)
    const newFile = makeFile('new', 40, 3000)

    const cache = new ImageCache(makeConfigManager(biliCacheDir), { cacheDir, maxBytes: 100 })
    await cache.evictIfNeeded()

    expect(fs.existsSync(oldFile)).toBe(false)
    expect(fs.existsSync(midFile)).toBe(true)
    expect(fs.existsSync(newFile)).toBe(true)
    expect(await cache.stats()).toEqual({ files: 2, bytes: 80 })
    cache.dispose()
  })

  it('serves valid local covers inside cachePath and blocks traversal, symlinks, and non-images', async () => {
    const validCover = path.join(biliCacheDir, 'group.jpg')
    const fakeCover = path.join(biliCacheDir, 'fake.jpg')
    const outsideCover = path.join(rootDir, 'outside.jpg')
    const symlinkCover = path.join(biliCacheDir, 'link.jpg')

    fs.writeFileSync(validCover, JPEG_BYTES)
    fs.writeFileSync(fakeCover, 'not an image')
    fs.writeFileSync(outsideCover, JPEG_BYTES)
    fs.symlinkSync(outsideCover, symlinkCover)

    const cache = new ImageCache(makeConfigManager(biliCacheDir), { cacheDir })

    const ok = await cache.handleRequest(new Request(`bilimux-img://local?p=${encodeURIComponent(validCover)}`))
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Content-Type')).toBe('image/jpeg')

    const nonImage = await cache.handleRequest(new Request(`bilimux-img://local?p=${encodeURIComponent(fakeCover)}`))
    expect(nonImage.status).toBe(403)

    const traversal = await cache.handleRequest(
      new Request(`bilimux-img://local?p=${encodeURIComponent(path.join(biliCacheDir, '..', 'outside.jpg'))}`)
    )
    expect(traversal.status).toBe(403)

    const escapedLink = await cache.handleRequest(
      new Request(`bilimux-img://local?p=${encodeURIComponent(symlinkCover)}`)
    )
    expect(escapedLink.status).toBe(403)
    cache.dispose()
  })
})
