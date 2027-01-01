import { DESKTOP_USER_AGENT, DOMAIN, ERROR_CODE } from '@main/config/constants'
import { BiliResponseType } from '@shared/types'
import type { Got, OptionsOfJSONResponseBody } from 'got'
import got from 'got'
import { app } from 'electron/main'
import fs from 'node:fs'
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { CookieJar } from 'tough-cookie'
import { resetWbiKeys } from '../utils/wbi'
import logger from './Logger'

export type HttpGetJson = (url: string, options?: OptionsOfJSONResponseBody) => Promise<BiliResponseType>

export type DownloadFileResponseInfo = {
  statusCode: number
  totalSize: number
  contentLength: number
  headers: Record<string, unknown>
}

export type DownloadFileOptions = {
  /** 已下载字节数，>0 时发送 Range 请求并从文件末尾追加 */
  offset?: number
  /** 用于暂停/取消下载 */
  signal?: AbortSignal
  /** 响应头就绪时回调，可用于记录总大小 */
  onResponse?: (info: DownloadFileResponseInfo) => void
  /** 校验响应是否可继续，返回错误信息时中断本次下载 */
  validateResponse?: (info: DownloadFileResponseInfo) => string | undefined
  /** 同一文件并发分片数；1 表示顺序分段 */
  concurrency?: number
}

const DOWNLOAD_CHUNK_SIZE = 16 * 1024 * 1024
const DOWNLOAD_SEGMENT_CONCURRENCY = 4

export default class HttpClient {
  cookieJar: CookieJar
  client: Got
  private cookieFilePath: string
  private cookieSaveTimer: NodeJS.Timeout | null = null
  private cookieSaveChain: Promise<void> = Promise.resolve()

  constructor() {
    this.cookieFilePath = path.join(app.getPath('userData'), 'cookies.json')
    this.cookieJar = this.loadCookieJar()
    this.client = this.initGot()
  }

  private initGot(): Got {
    const client = got.extend({
      cookieJar: this.cookieJar,
      headers: {
        'User-Agent': DESKTOP_USER_AGENT,
        Referer: DOMAIN
      },
      hooks: {
        afterResponse: [
          response => {
            if (response.statusCode >= 200 && response.statusCode < 300) {
              // 响应成功后防抖持久化 cookie，避免登录态丢失；写的是独立小文件
              this.scheduleCookieSave()
            }
            if (response.request.options.responseType === 'json' && (response.body as BiliResponseType).code !== 0) {
              const { code, message } = response.body as BiliResponseType
              const msg = message ? message : ERROR_CODE[code]
              logger.error(`[Request Error] ${code}: ${msg}`)
            }
            return response
          }
        ],
        beforeError: [
          error => {
            const { response } = error
            logger.error(`[Error] ${response?.statusCode} ${error.message}`, {
              url: response?.url,
              body: response?.body
            })
            return error
          }
        ]
      }
    })

    return client
  }

  private loadCookieJar() {
    try {
      const cookieStr = fs.readFileSync(this.cookieFilePath, 'utf8')
      const parsed = JSON.parse(cookieStr)
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { cookies?: unknown[] }).cookies)) {
        return CookieJar.deserializeSync(parsed as Parameters<typeof CookieJar.deserializeSync>[0])
      }
      logger.warn('[Cookie] Cookie 文件格式异常，已忽略')
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') {
        logger.warn('[Cookie] 读取 Cookie 文件失败:', error)
      }
    }
    return new CookieJar()
  }

  /**
   * 防抖调度一次 Cookie 落盘（高频请求时合并写入）
   */
  private scheduleCookieSave(): void {
    if (this.cookieSaveTimer) return
    this.cookieSaveTimer = setTimeout(() => {
      this.cookieSaveTimer = null
      void this.flushCookieJar()
    }, 300)
  }

  /**
   * 立即持久化 Cookie 到独立配置文件
   */
  public saveCookieJar(): Promise<void> {
    if (this.cookieSaveTimer) {
      clearTimeout(this.cookieSaveTimer)
      this.cookieSaveTimer = null
    }
    return this.flushCookieJar()
  }

  /**
   * 写入 cookies.json（串行队列 + 临时文件原子替换）
   */
  public flushCookieJar(): Promise<void> {
    this.cookieSaveChain = this.cookieSaveChain
      .then(async () => {
        const cookie = this.cookieJar.serializeSync()
        if (!cookie) return
        await mkdir(path.dirname(this.cookieFilePath), { recursive: true })
        const tmpPath = `${this.cookieFilePath}.tmp`
        await writeFile(tmpPath, JSON.stringify(cookie), { encoding: 'utf8', mode: 0o600 })
        await rename(tmpPath, this.cookieFilePath)
        await chmod(this.cookieFilePath, 0o600)
      })
      .catch(error => {
        logger.error('[Cookie] 写入 Cookie 文件失败:', error)
      })
    return this.cookieSaveChain
  }

  /** 登录 Cookie 持久化文件路径（cookies.json） */
  public getCookieFilePath(): string {
    return this.cookieFilePath
  }

  async getCookieKey(key: string) {
    // 从整个 jar 中按 key 查找，避免 host-only cookie 因域名不匹配而查不到
    const cookies = await this.cookieJar.store.getAllCookies()
    return cookies.find(cookie => cookie.key === key)
  }

  /**
   * 退出登录：尽力通知 B 站服务端注销，然后清空内存与本地持久化的登录 Cookie
   */
  async logout(): Promise<void> {
    try {
      const biliJct = await this.getCookieKey('bili_jct')
      if (biliJct?.value) {
        await this.client('https://passport.bilibili.com/login/exit/v2', {
          method: 'POST',
          responseType: 'json',
          form: {
            biliCSRF: biliJct.value,
            gourl: DOMAIN
          }
        })
      }
    } catch (error) {
      logger.warn('[Logout] 通知 B 站服务端退出登录失败，继续清理本地登录态', error)
    }

    // 清空内存中的 Cookie（保持同一个 CookieJar 实例，避免已创建的 got 客户端失效）
    this.cookieJar.removeAllCookiesSync()
    // 清空基于账号信息缓存的 Wbi 密钥
    resetWbiKeys()
    // 立即把空 Cookie 写入独立文件
    await this.saveCookieJar()
    logger.info('[Logout] 本地登录信息已清空')
  }

  /**
   * 发送 GET 请求
   * @param url 请求地址
   * @param options 请求选项
   */
  public get: HttpGetJson = async (url, options) => {
    try {
      const response = await this.client<BiliResponseType>(url, { ...options, responseType: 'json', method: 'GET' })
      return response.body
    } catch (error) {
      logger.error(`[GET]: ${url}`, error)
      throw error
    }
  }

  public async getText(url: string): Promise<string> {
    const response = await this.client(url, { method: 'GET', responseType: 'text' })
    return String(response.body ?? '')
  }

  public async postForm<T>(url: string, form: Record<string, string>): Promise<BiliResponseType<T>> {
    const response = await this.client<BiliResponseType<T>>(url, {
      method: 'POST',
      form,
      responseType: 'json'
    })
    return response.body
  }

  private probeDownloadFile(url: string, signal?: AbortSignal): Promise<DownloadFileResponseInfo> {
    return new Promise((resolve, reject) => {
      let settled = false
      const stream = this.client.stream(url, {
        method: 'GET',
        headers: { Referer: DOMAIN, Range: 'bytes=0-0' },
        signal,
        retry: { limit: 0 }
      })
      stream.on('response', response => {
        if (settled) return
        const contentLength = Number(response.headers['content-length'] || 0)
        const contentRange =
          typeof response.headers['content-range'] === 'string' ? response.headers['content-range'] : ''
        const match = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(contentRange)
        let totalSize = 0
        if (response.statusCode === 206 && match) {
          totalSize = match[3] !== '*' ? Number(match[3]) : contentLength
        } else if (response.statusCode === 200) {
          totalSize = contentLength
        }
        settled = true
        stream.destroy()
        resolve({
          statusCode: response.statusCode,
          totalSize,
          contentLength,
          headers: response.headers as Record<string, unknown>
        })
      })
      stream.on('error', error => {
        if (settled) return
        settled = true
        reject(error)
      })
    })
  }

  private downloadPart(
    url: string,
    partPath: string,
    start: number,
    end: number,
    append: boolean,
    expectedTotal: number,
    signal: AbortSignal | undefined,
    onBytes: (bytes: number) => void,
    validateResponse?: (info: DownloadFileResponseInfo) => string | undefined
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false
      const stream = this.client.stream(url, {
        method: 'GET',
        headers: { Referer: DOMAIN, Range: `bytes=${start}-${end}` },
        signal,
        retry: { limit: 0 }
      })

      const fail = (error: Error): void => {
        if (settled) return
        settled = true
        stream.destroy()
        reject(error)
      }

      stream.on('response', response => {
        const contentLength = Number(response.headers['content-length'] || 0)
        const contentRange =
          typeof response.headers['content-range'] === 'string' ? response.headers['content-range'] : ''
        if (response.statusCode !== 206) {
          const error = new Error(
            response.statusCode === 416
              ? '本地文件已完整'
              : response.statusCode === 200
                ? '服务器不支持 Range，需要从头下载'
                : `下载分段失败: HTTP ${response.statusCode}`
          ) as NodeJS.ErrnoException
          if (response.statusCode === 416) error.code = 'RANGE_NOT_SATISFIABLE'
          else if (response.statusCode === 200) error.code = 'RANGE_NOT_SUPPORTED'
          fail(error)
          return
        }
        const match = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(contentRange)
        if (!match || Number(match[1]) !== start) {
          const error = new Error(
            `返回的 Range 不匹配: ${contentRange || '缺少 Content-Range'}`
          ) as NodeJS.ErrnoException
          error.code = 'RESUME_MISMATCH'
          fail(error)
          return
        }
        const totalSize = match[3] !== '*' ? Number(match[3]) : contentLength + start
        if (totalSize !== expectedTotal) {
          const error = new Error(`文件总大小已变化: ${expectedTotal} -> ${totalSize}`) as NodeJS.ErrnoException
          error.code = 'RESUME_MISMATCH'
          fail(error)
          return
        }
        const invalidMessage = validateResponse?.({
          statusCode: response.statusCode,
          totalSize,
          contentLength,
          headers: response.headers as Record<string, unknown>
        })
        if (invalidMessage) {
          const error = new Error(invalidMessage) as NodeJS.ErrnoException
          error.code = 'RESUME_MISMATCH'
          fail(error)
        }
      })

      stream.on('data', chunk => {
        onBytes(chunk.length)
      })
      stream.on('error', error => {
        if (settled) return
        settled = true
        reject(error)
      })

      pipeline(stream, fs.createWriteStream(partPath, { flags: append ? 'a' : 'w' }))
        .then(() => {
          if (settled) return
          settled = true
          resolve()
        })
        .catch(error => {
          if (settled) return
          settled = true
          reject(error)
        })
    })
  }

  /**
   * 多连接并发下载同一文件的不同 Range 片段；完成后按顺序合并为完整文件。
   * 返回 false 表示服务器不支持 Range，由调用方回退为顺序下载。
   */
  private async downloadFileParallel(
    url: string,
    destPath: string,
    onProgress: ((percent: number, received: number, total: number) => void) | undefined,
    options: DownloadFileOptions | undefined,
    concurrency: number
  ): Promise<boolean> {
    const probe = await this.probeDownloadFile(url, options?.signal)
    if (probe.statusCode !== 206 || probe.totalSize <= 0) return false
    const total = probe.totalSize
    const invalidMessage = options?.validateResponse?.({
      statusCode: probe.statusCode,
      totalSize: total,
      contentLength: probe.contentLength,
      headers: probe.headers
    })
    if (invalidMessage) {
      const error = new Error(invalidMessage) as NodeJS.ErrnoException
      error.code = 'RESUME_MISMATCH'
      throw error
    }
    options?.onResponse?.({
      statusCode: probe.statusCode,
      totalSize: total,
      contentLength: probe.contentLength,
      headers: probe.headers
    })

    const partsDir = `${destPath}.parts`
    const metaPath = path.join(partsDir, 'meta.json')
    let reusable = false
    try {
      const meta = JSON.parse(await fs.promises.readFile(metaPath, 'utf8')) as { total?: number }
      reusable = meta.total === total
    } catch {
      // 没有可复用的分片元数据
    }
    if (!reusable) {
      await fs.promises.rm(partsDir, { recursive: true, force: true })
    }
    await fs.promises.mkdir(partsDir, { recursive: true })
    if (!reusable) await fs.promises.writeFile(metaPath, JSON.stringify({ total }), 'utf8')

    const chunkCount = Math.ceil(total / DOWNLOAD_CHUNK_SIZE)
    const chunks = Array.from({ length: chunkCount }, (_, index) => {
      const start = index * DOWNLOAD_CHUNK_SIZE
      const end = Math.min(start + DOWNLOAD_CHUNK_SIZE, total) - 1
      return { index, start, end, expected: end - start + 1, partPath: path.join(partsDir, `chunk-${index}.part`) }
    })
    let received = 0
    for (const chunk of chunks) {
      try {
        const stat = await fs.promises.stat(chunk.partPath)
        if (stat.isFile() && stat.size > 0) {
          if (stat.size > chunk.expected) {
            await fs.promises.rm(chunk.partPath, { force: true })
          } else {
            received += stat.size
          }
        }
      } catch {
        // 分片尚未开始
      }
    }

    let lastProgressAt = 0
    const emitProgress = (force = false): void => {
      if (total <= 0) return
      const percent = Math.min(100, Math.round((received / total) * 100))
      const now = Date.now()
      if (!force && now - lastProgressAt < 100) return
      lastProgressAt = now
      onProgress?.(percent, received, total)
    }
    emitProgress(true)

    let nextIndex = 0
    let firstError: unknown = null
    const chunkAbort = new AbortController()
    const onOuterAbort = (): void => {
      chunkAbort.abort()
    }
    options?.signal?.addEventListener('abort', onOuterAbort, { once: true })

    const worker = async (): Promise<void> => {
      while (true) {
        if (chunkAbort.signal.aborted) return
        const index = nextIndex
        nextIndex += 1
        if (index >= chunks.length) return
        const chunk = chunks[index]
        let existing: number
        try {
          existing = (await fs.promises.stat(chunk.partPath)).size
        } catch {
          existing = 0
        }
        if (existing >= chunk.expected) continue
        const start = chunk.start + existing
        await this.downloadPart(
          url,
          chunk.partPath,
          start,
          chunk.end,
          existing > 0,
          total,
          chunkAbort.signal,
          bytes => {
            received += bytes
            emitProgress()
          },
          options?.validateResponse
        )
      }
    }

    try {
      const results = await Promise.allSettled(
        Array.from({ length: Math.min(concurrency, chunkCount) }, () =>
          worker().catch(error => {
            if (!firstError) {
              firstError = error
              chunkAbort.abort()
            }
          })
        )
      )
      void results
      if (options?.signal?.aborted) {
        const error = new Error('已取消') as NodeJS.ErrnoException
        error.name = 'AbortError'
        throw error
      }
      if (firstError) throw firstError
      for (const chunk of chunks) {
        const stat = await fs.promises.stat(chunk.partPath).catch(() => null)
        if (!stat || stat.size !== chunk.expected) {
          throw new Error(`分片写入不完整: ${path.basename(chunk.partPath)}`)
        }
      }
      emitProgress(true)
      await fs.promises.mkdir(path.dirname(destPath), { recursive: true })
      const out = await fs.promises.open(destPath, 'w')
      try {
        for (const chunk of chunks) {
          const buffer = await fs.promises.readFile(chunk.partPath)
          await out.write(buffer)
        }
      } finally {
        await out.close()
      }
      await fs.promises.rm(partsDir, { recursive: true, force: true })
      return true
    } finally {
      options?.signal?.removeEventListener('abort', onOuterAbort)
    }
  }

  /**
   * 下载文件到本地。B 站 CDN 已开始拒绝不带 Range 的整文件请求，因此统一按有界分段拉取。
   * @param url 文件地址
   * @param destPath 目标路径
   * @param onProgress 下载进度回调 (百分比 0-100, 已接收字节, 总字节)
   * @param options 断点续传相关选项
   */
  public downloadFile = async (
    url: string,
    destPath: string,
    onProgress?: (percent: number, received: number, total: number) => void,
    options?: DownloadFileOptions
  ): Promise<void> => {
    const initialOffset = Math.max(0, options?.offset ?? 0)
    const concurrency = Math.max(1, Math.min(8, Math.trunc(options?.concurrency ?? DOWNLOAD_SEGMENT_CONCURRENCY)))
    if (initialOffset === 0 && concurrency > 1) {
      const completed = await this.downloadFileParallel(url, destPath, onProgress, options, concurrency)
      if (completed) return
    }
    let received = initialOffset
    let total = 0
    let lastProgressAt = 0

    const emitProgress = (force = false): void => {
      if (total <= 0) return
      const percent = Math.min(100, Math.round((received / total) * 100))
      const now = Date.now()
      if (!force && now - lastProgressAt < 100) return
      lastProgressAt = now
      onProgress?.(percent, received, total)
    }

    const requestChunk = (start: number): Promise<{ fullBody: boolean }> => {
      return new Promise((resolve, reject) => {
        let settled = false
        let chunkReceived = 0
        let fullBody = false
        const downloadStream = this.client.stream(url, {
          method: 'GET',
          headers: {
            Referer: DOMAIN,
            Range: `bytes=${start}-${start + DOWNLOAD_CHUNK_SIZE - 1}`
          },
          signal: options?.signal,
          retry: { limit: 0 }
        })

        const fail = (error: Error): void => {
          if (settled) return
          settled = true
          downloadStream.destroy()
          reject(error)
        }

        downloadStream.on('response', response => {
          const contentLength = Number(response.headers['content-length'] || 0)
          const contentRange = response.headers['content-range']

          // 本地文件已经覆盖全部字节：Range 起点越界
          if (response.statusCode === 416) {
            const error = new Error('本地文件已完整')
            ;(error as NodeJS.ErrnoException).code = 'RANGE_NOT_SATISFIABLE'
            fail(error)
            return
          }

          // 请求了 Range 却返回 200：服务器不支持断点续传，必须从头下载
          if (start > 0 && response.statusCode === 200) {
            const error = new Error('服务器不支持 Range，需要从头下载')
            ;(error as NodeJS.ErrnoException).code = 'RANGE_NOT_SUPPORTED'
            fail(error)
            return
          }

          let totalSize: number
          if (response.statusCode === 200) {
            fullBody = true
            totalSize = contentLength
          } else {
            const rangeMatch =
              typeof contentRange === 'string' ? /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(contentRange) : null
            if (rangeMatch) {
              if (Number(rangeMatch[1]) !== start) {
                const error = new Error(`返回的 Range 起点不匹配: ${rangeMatch[1]} != ${start}`)
                ;(error as NodeJS.ErrnoException).code = 'RESUME_MISMATCH'
                fail(error)
                return
              }
              totalSize = rangeMatch[3] !== '*' ? Number(rangeMatch[3]) : contentLength + start
            } else {
              totalSize = contentLength + start
            }
          }

          const invalidMessage = options?.validateResponse?.({
            statusCode: response.statusCode,
            totalSize,
            contentLength,
            headers: response.headers
          })
          if (invalidMessage) {
            const error = new Error(invalidMessage)
            ;(error as NodeJS.ErrnoException).code = 'RESUME_MISMATCH'
            fail(error)
            return
          }

          if (totalSize > 0) total = totalSize
          options?.onResponse?.({
            statusCode: response.statusCode,
            totalSize,
            contentLength,
            headers: response.headers
          })
        })

        downloadStream.on('data', chunk => {
          chunkReceived += chunk.length
          received += chunk.length
          emitProgress()
        })

        downloadStream.on('end', () => {
          emitProgress(true)
        })

        downloadStream.on('error', error => {
          if (settled) return
          settled = true
          reject(error)
        })

        pipeline(downloadStream, fs.createWriteStream(destPath, { flags: start > 0 ? 'a' : 'w' }))
          .then(() => {
            if (settled) return
            settled = true
            if (chunkReceived <= 0) {
              reject(new Error('下载未接收到数据'))
              return
            }
            resolve({ fullBody })
          })
          .catch(error => {
            if (settled) return
            settled = true
            reject(error)
          })
      })
    }

    while (true) {
      if (total > 0 && received >= total) break
      const before = received
      const { fullBody } = await requestChunk(received)
      if (fullBody) break
      if (received === before) break
      if (total > 0 && received >= total) break
    }

    if (total <= 0 && received > 0) {
      total = received
      emitProgress(true)
    }
  }
}
