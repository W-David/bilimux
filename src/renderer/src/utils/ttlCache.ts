type CacheEntry<T> = {
  value: T
  expiresAt: number
}

export type TtlCacheOptions = {
  ttlMs: number
  maxEntries?: number
}

export type TtlCache<T> = {
  /** 同步读取新鲜缓存；过期或不存在返回 null */
  peek: (key: string) => T | null
  /** 命中新鲜缓存直接返回；并发请求共享同一个 Promise；失败不写入缓存 */
  get: (key: string, loader: () => Promise<T>) => Promise<T>
  delete: (key: string) => void
  clear: () => void
}

/**
 * 轻量 TTL + LRU 缓存，带并发去重。
 * 用于渲染进程预加载：避免悬停预取与点击后的正式加载重复发起请求。
 */
export function createTtlCache<T>(options: TtlCacheOptions): TtlCache<T> {
  const { ttlMs, maxEntries = 100 } = options
  const entries = new Map<string, CacheEntry<T>>()
  const inflight = new Map<string, Promise<T>>()
  let generation = 0

  const read = (key: string): T | null => {
    const entry = entries.get(key)
    if (!entry) return null
    if (entry.expiresAt <= Date.now()) {
      entries.delete(key)
      return null
    }
    // 命中后移到队尾，实现 LRU 淘汰顺序
    entries.delete(key)
    entries.set(key, entry)
    return entry.value
  }

  return {
    peek: read,
    get(key, loader) {
      const cached = read(key)
      if (cached !== null) return Promise.resolve(cached)
      const pending = inflight.get(key)
      if (pending) return pending

      const gen = generation
      const task = loader()
        .then(value => {
          if (gen !== generation) return value
          entries.delete(key)
          entries.set(key, { value, expiresAt: Date.now() + ttlMs })
          while (entries.size > maxEntries) {
            const oldest = entries.keys().next().value
            if (oldest === undefined) break
            entries.delete(oldest)
          }
          return value
        })
        .finally(() => {
          if (inflight.get(key) === task) inflight.delete(key)
        })
      inflight.set(key, task)
      return task
    },
    delete(key) {
      entries.delete(key)
    },
    clear() {
      generation += 1
      entries.clear()
      inflight.clear()
    }
  }
}
