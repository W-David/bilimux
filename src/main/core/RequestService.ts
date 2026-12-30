import type { BiliResponseType } from '@shared/types'
import type HttpClient from './HttpClient'
import type RequestCacheStore from './RequestCacheStore'

export type RequestSearchParams = Record<string, string | number | boolean | undefined>

export type RequestOptions = {
  searchParams?: RequestSearchParams
  headers?: Record<string, string>
  /** 跳过缓存读取，强制重新请求并回写缓存 */
  noCache?: boolean
}

export type RequestPolicy = {
  host: string
  pathname: string
  ttlMs: number
}

export type CachePolicy = {
  ttlMs: number
}

const MAX_CACHE_ENTRIES = 300

/** 所有走请求层的网络请求统一补足到这个最小耗时；缓存命中不补足 */
export const MIN_REQUEST_DURATION_MS = 200

/**
 * 需要走请求层缓存的只读接口白名单。
 * 只匹配 api.bilibili.com 上的固定 pathname，其余请求原样透传。
 */
export const REQUEST_POLICIES: readonly RequestPolicy[] = [
  { host: 'api.bilibili.com', pathname: '/x/web-interface/view', ttlMs: 10 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/player/pagelist', ttlMs: 30 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/v3/fav/resource/list', ttlMs: 2 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/v3/fav/folder/created/list', ttlMs: 2 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/v3/fav/folder/created/list-all', ttlMs: 2 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/v3/fav/folder/info', ttlMs: 5 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/x/space/bangumi/follow/list', ttlMs: 2 * 60_000 },
  { host: 'api.bilibili.com', pathname: '/pgc/view/web/season', ttlMs: 10 * 60_000 }
]

type CacheEntry = {
  value: unknown
  expiresAt: number
}

type CacheRunOptions<T> = {
  bypassCache?: boolean
  shouldCache?: (value: T) => boolean
  /** 是否写入/读取持久化磁盘缓存（白名单接口默认开启，通用 cached 默认仅内存） */
  persist?: boolean
}

function appendSearchParams(pairs: Array<[string, string]>, params?: RequestSearchParams): void {
  if (!params) return
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) pairs.push([key, String(value)])
  }
}

function buildCacheKey(url: URL, searchParams?: RequestSearchParams): string {
  const pairs: Array<[string, string]> = []
  for (const [key, value] of url.searchParams.entries()) pairs.push([key, value])
  appendSearchParams(pairs, searchParams)
  pairs.sort(([aKey, aValue], [bKey, bValue]) =>
    aKey === bKey ? aValue.localeCompare(bValue) : aKey.localeCompare(bKey)
  )
  const query = pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`
}

async function waitAtLeast(startedAt: number, minDurationMs: number): Promise<void> {
  const remaining = minDurationMs - (Date.now() - startedAt)
  if (remaining <= 0) return
  await new Promise<void>(resolve => setTimeout(resolve, remaining))
}

export default class RequestService {
  private httpClient: HttpClient
  private policies: readonly RequestPolicy[]
  private store?: RequestCacheStore
  private cache = new Map<string, CacheEntry>()
  private inflight = new Map<string, Promise<unknown>>()
  private generation = 0

  constructor(
    httpClient: HttpClient,
    policies: readonly RequestPolicy[] = REQUEST_POLICIES,
    store?: RequestCacheStore
  ) {
    this.httpClient = httpClient
    this.policies = policies
    this.store = store
  }

  /**
   * 发起 GET 请求：命中白名单时走缓存与并发去重。
   */
  public get(url: string, options?: RequestOptions): Promise<BiliResponseType> {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return this.httpClient.get(url, { searchParams: options?.searchParams, headers: options?.headers })
    }

    const policy = this.findPolicy(parsed)
    const httpOptions = { searchParams: options?.searchParams, headers: options?.headers }
    if (!policy) return this.httpClient.get(url, httpOptions)

    const key = buildCacheKey(parsed, options?.searchParams)
    return this.runCached(key, { ttlMs: policy.ttlMs }, () => this.httpClient.get(url, httpOptions), {
      bypassCache: options?.noCache,
      shouldCache: response => response.code === 0,
      persist: true
    })
  }

  /**
   * 通用缓存入口：供主进程内部业务请求（如清晰度探测）复用同一套缓存/去重逻辑。
   */
  public cached<T>(
    key: string,
    policy: CachePolicy,
    loader: () => Promise<T>,
    options?: CacheRunOptions<T>
  ): Promise<T> {
    return this.runCached(`custom:${key}`, policy, loader, options)
  }

  /** 清空缓存；同时让已在途的旧请求不再回写缓存 */
  public clear(): void {
    this.generation += 1
    this.cache.clear()
    this.inflight.clear()
    this.clearStoredCache()
  }

  private findPolicy(url: URL): RequestPolicy | undefined {
    return this.policies.find(policy => policy.host === url.hostname && policy.pathname === url.pathname)
  }

  private readCache<T>(key: string): T | undefined {
    const entry = this.cache.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(key)
      return undefined
    }
    // 命中后移到队尾，实现 LRU 淘汰顺序
    this.cache.delete(key)
    this.cache.set(key, entry)
    return entry.value as T
  }

  private writeCache(key: string, value: unknown, ttlMs: number): void {
    if (ttlMs <= 0) return
    this.cache.delete(key)
    this.cache.set(key, { value, expiresAt: Date.now() + ttlMs })
    while (this.cache.size > MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value
      if (oldest === undefined) break
      this.cache.delete(oldest)
    }
  }

  private runCached<T>(
    key: string,
    policy: CachePolicy,
    loader: () => Promise<T>,
    options?: CacheRunOptions<T>
  ): Promise<T> {
    const bypass = Boolean(options?.bypassCache)
    if (!bypass) {
      const cached = this.readCache<T>(key)
      if (cached !== undefined) return Promise.resolve(cached)
      if (options?.persist) {
        const stored = this.readStoredCache<T>(key)
        if (stored && stored.expiresAt > Date.now()) {
          this.writeCache(key, stored.value, stored.expiresAt - Date.now())
          return Promise.resolve(stored.value)
        }
      }
      const pending = this.inflight.get(key) as Promise<T> | undefined
      if (pending) return pending
    }

    const generation = this.generation
    const startedAt = Date.now()
    const task = (async () => {
      try {
        const value = await loader()
        await waitAtLeast(startedAt, MIN_REQUEST_DURATION_MS)
        if (
          generation === this.generation &&
          policy.ttlMs > 0 &&
          (options?.shouldCache ? options.shouldCache(value) : true)
        ) {
          this.writeCache(key, value, policy.ttlMs)
          if (options?.persist) this.writeStoredCache(key, value, policy.ttlMs)
        }
        return value
      } catch (error) {
        await waitAtLeast(startedAt, MIN_REQUEST_DURATION_MS)
        throw error
      } finally {
        if (!bypass && generation === this.generation) this.inflight.delete(key)
      }
    })()
    if (!bypass) this.inflight.set(key, task)
    return task
  }

  private readStoredCache<T>(key: string): { value: T; expiresAt: number } | undefined {
    if (!this.store) return undefined
    try {
      return this.store.get<T>(key)
    } catch {
      return undefined
    }
  }

  private writeStoredCache(key: string, value: unknown, ttlMs: number): void {
    if (!this.store) return
    try {
      this.store.set(key, value, ttlMs)
    } catch {
      // 磁盘缓存写入失败不影响正常请求
    }
  }

  private clearStoredCache(): void {
    if (!this.store) return
    try {
      this.store.clear()
    } catch {
      // 清空失败时保持内存清理完成即可
    }
  }
}
