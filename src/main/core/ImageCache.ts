import { BILI_IMG_PROTOCOL } from '@shared/bili-image'
import type { ImageCacheStats } from '@shared/types'
import { app, net, protocol } from 'electron'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { assertAllowedPath, isPathInside } from '../utils/allowed-path'
import { assertAllowedImageUrl } from '../utils/allowed-url'
import type ConfigManager from './ConfigManager'
import logger from './Logger'

const DEFAULT_MAX_BYTES = 150 * 1024 * 1024
const EVICT_TARGET_RATIO = 0.8
const MAX_SINGLE_IMAGE_BYTES = 10 * 1024 * 1024
const TOUCH_INTERVAL_MS = 60 * 60 * 1000
const EVICT_DEBOUNCE_MS = 5000
const TMP_STALE_MS = 5 * 60 * 1000
const FETCH_TIMEOUT_MS = 15_000
const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

type CachedPayload = {
  data: Uint8Array
  mime: string
}

export type ImageFetcher = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal }
) => Promise<Response>

/**
 * 通过文件头魔数识别图片 MIME，拒绝 HTML 错误页或非图片伪造文件
 */
export function detectImageMime(buf: Uint8Array): string | null {
  if (buf.length < 4) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg'
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png'
  }
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return 'image/gif'
  }
  if (buf.length >= 12) {
    const view = Buffer.from(buf.buffer, buf.byteOffset, 12)
    if (view.toString('ascii', 0, 4) === 'RIFF' && view.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp'
    }
    if (view.toString('ascii', 4, 8) === 'ftyp') {
      const brand = view.toString('ascii', 8, 12)
      if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
        return 'image/avif'
      }
    }
  }
  return null
}

/**
 * 在 app.whenReady() 之前注册 bilimux-img 特权协议
 */
export function registerImageProtocolScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: BILI_IMG_PROTOCOL,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true
      }
    }
  ])
}

export default class ImageCache {
  private configManager: ConfigManager
  private cacheDir: string
  private maxBytes: number
  private fetcher: ImageFetcher
  private inflight = new Map<string, Promise<CachedPayload | null>>()
  private evictTimer: NodeJS.Timeout | null = null
  private evicting: Promise<void> | null = null

  constructor(
    configManager: ConfigManager,
    options?: {
      cacheDir?: string
      maxBytes?: number
      fetcher?: ImageFetcher
    }
  ) {
    this.configManager = configManager
    this.cacheDir = options?.cacheDir ?? path.join(app.getPath('userData'), 'image-cache')
    this.maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES
    this.fetcher =
      options?.fetcher ??
      ((url, init) => net.fetch(url, { headers: init.headers, credentials: 'omit', signal: init.signal }))
  }

  /**
   * 注册 bilimux-img:// 协议处理器并异步执行一次启动容量清理
   */
  public registerProtocol(): void {
    protocol.handle(BILI_IMG_PROTOCOL, request => this.handleRequest(request))
    void this.evictIfNeeded().catch(error => {
      logger.warn('[ImageCache] 启动清理失败', error)
    })
  }

  public async handleRequest(request: Request): Promise<Response> {
    let parsed: URL
    try {
      parsed = new URL(request.url)
    } catch {
      return new Response(null, { status: 400 })
    }

    if (parsed.hostname === 'remote') {
      return this.serveRemote(parsed.searchParams.get('u') ?? '')
    }
    if (parsed.hostname === 'local') {
      return this.serveLocal(parsed.searchParams.get('p') ?? '')
    }
    return new Response(null, { status: 404 })
  }

  private async serveRemote(rawUrl: string): Promise<Response> {
    let allowed: URL
    try {
      allowed = assertAllowedImageUrl(rawUrl)
    } catch {
      return new Response(null, { status: 403 })
    }

    const url = allowed.toString()
    const key = createHash('sha256').update(url).digest('hex')
    const filePath = path.join(this.cacheDir, key)

    try {
      const stat = await fs.promises.stat(filePath)
      if (stat.isFile() && stat.size > 0 && stat.size <= MAX_SINGLE_IMAGE_BYTES) {
        const buf = new Uint8Array(await fs.promises.readFile(filePath))
        const mime = detectImageMime(buf)
        if (mime) {
          if (Date.now() - stat.mtimeMs > TOUCH_INTERVAL_MS) {
            const now = new Date()
            void fs.promises.utimes(filePath, now, now).catch(() => undefined)
          }
          return this.imageResponse(buf, mime)
        }
        await fs.promises.rm(filePath, { force: true }).catch(() => undefined)
      }
    } catch {
      // 缓存未命中
    }

    let pending = this.inflight.get(key)
    if (!pending) {
      pending = this.fetchAndStore(url, filePath).finally(() => {
        this.inflight.delete(key)
      })
      this.inflight.set(key, pending)
    }

    const payload = await pending
    if (!payload) {
      return new Response(null, { status: 502 })
    }
    return this.imageResponse(payload.data, payload.mime)
  }

  private async fetchAndStore(url: string, filePath: string): Promise<CachedPayload | null> {
    let response: Response
    try {
      response = await this.fetcher(url, {
        headers: { 'User-Agent': DESKTOP_UA },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
      })
    } catch (error) {
      logger.warn(`[ImageCache] 拉取图片失败: ${url}`, error)
      return null
    }

    if (!response.ok) return null

    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > MAX_SINGLE_IMAGE_BYTES) return null

    let data: Uint8Array
    try {
      data = new Uint8Array(await response.arrayBuffer())
    } catch {
      return null
    }

    if (data.byteLength === 0 || data.byteLength > MAX_SINGLE_IMAGE_BYTES) return null

    const mime = detectImageMime(data)
    if (!mime) return null

    const tmpPath = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`
    try {
      await fs.promises.mkdir(this.cacheDir, { recursive: true })
      await fs.promises.writeFile(tmpPath, data)
      await fs.promises.rename(tmpPath, filePath)
      this.scheduleEvict()
    } catch (error) {
      await fs.promises.rm(tmpPath, { force: true }).catch(() => undefined)
      logger.warn(`[ImageCache] 写入磁盘缓存失败: ${filePath}`, error)
    }

    return { data, mime }
  }

  private async serveLocal(rawPath: string): Promise<Response> {
    const cacheRoot = this.configManager.getStore()['convert-config'].cachePath
    if (!cacheRoot || !rawPath) {
      return new Response(null, { status: 403 })
    }

    let resolved: string
    try {
      resolved = assertAllowedPath(rawPath, [cacheRoot], '本地封面路径')
    } catch {
      return new Response(null, { status: 403 })
    }

    try {
      const [realTarget, realRoot] = await Promise.all([
        fs.promises.realpath(resolved),
        fs.promises.realpath(cacheRoot)
      ])
      if (!isPathInside(realTarget, realRoot)) {
        return new Response(null, { status: 403 })
      }
      const stat = await fs.promises.stat(realTarget)
      if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_SINGLE_IMAGE_BYTES) {
        return new Response(null, { status: 404 })
      }
      const data = new Uint8Array(await fs.promises.readFile(realTarget))
      const mime = detectImageMime(data)
      if (!mime) {
        return new Response(null, { status: 403 })
      }
      return this.imageResponse(data, mime, 'public, max-age=3600')
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') {
        return new Response(null, { status: 404 })
      }
      return new Response(null, { status: 403 })
    }
  }

  private imageResponse(
    data: Uint8Array,
    mime: string,
    cacheControl = 'public, max-age=31536000, immutable'
  ): Response {
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': cacheControl
      }
    })
  }

  private scheduleEvict(): void {
    if (this.evictTimer) return
    this.evictTimer = setTimeout(() => {
      this.evictTimer = null
      void this.evictIfNeeded().catch(error => {
        logger.warn('[ImageCache] 淘汰缓存失败', error)
      })
    }, EVICT_DEBOUNCE_MS)
    this.evictTimer.unref()
  }

  public async evictIfNeeded(): Promise<void> {
    if (this.evicting) return this.evicting

    const run = async (): Promise<void> => {
      let entries: fs.Dirent[]
      try {
        entries = await fs.promises.readdir(this.cacheDir, { withFileTypes: true })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
        throw error
      }

      const now = Date.now()
      const files: Array<{ fullPath: string; size: number; mtimeMs: number }> = []
      let totalBytes = 0

      for (const entry of entries) {
        if (!entry.isFile()) continue
        const fullPath = path.join(this.cacheDir, entry.name)
        let stat: fs.Stats
        try {
          stat = await fs.promises.stat(fullPath)
        } catch {
          continue
        }
        if (entry.name.endsWith('.tmp')) {
          if (now - stat.mtimeMs > TMP_STALE_MS) {
            await fs.promises.rm(fullPath, { force: true }).catch(() => undefined)
          }
          continue
        }
        files.push({ fullPath, size: stat.size, mtimeMs: stat.mtimeMs })
        totalBytes += stat.size
      }

      if (totalBytes <= this.maxBytes) return

      const targetBytes = Math.floor(this.maxBytes * EVICT_TARGET_RATIO)
      files.sort((a, b) => a.mtimeMs - b.mtimeMs)

      for (const file of files) {
        if (totalBytes <= targetBytes) break
        try {
          await fs.promises.rm(file.fullPath, { force: true })
          totalBytes -= file.size
        } catch {
          // 忽略并发删除失败
        }
      }
    }

    this.evicting = run().finally(() => {
      this.evicting = null
    })
    return this.evicting
  }

  public async stats(): Promise<ImageCacheStats> {
    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(this.cacheDir, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return { files: 0, bytes: 0 }
      }
      throw error
    }

    let files = 0
    let bytes = 0
    for (const entry of entries) {
      if (!entry.isFile() || entry.name.endsWith('.tmp')) continue
      try {
        const stat = await fs.promises.stat(path.join(this.cacheDir, entry.name))
        files += 1
        bytes += stat.size
      } catch {
        // 忽略已删文件
      }
    }
    return { files, bytes }
  }

  public async clear(): Promise<void> {
    this.dispose()
    if (this.evicting) {
      await this.evicting.catch(() => undefined)
    }

    let entries: fs.Dirent[]
    try {
      entries = await fs.promises.readdir(this.cacheDir, { withFileTypes: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return
      }
      throw error
    }

    await Promise.all(
      entries
        .filter(entry => entry.isFile())
        .map(entry => fs.promises.rm(path.join(this.cacheDir, entry.name), { force: true }).catch(() => undefined))
    )
  }

  public dispose(): void {
    if (this.evictTimer) {
      clearTimeout(this.evictTimer)
      this.evictTimer = null
    }
  }
}
