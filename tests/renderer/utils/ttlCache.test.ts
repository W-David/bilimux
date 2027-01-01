import { createTtlCache } from '@renderer/utils/ttlCache'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('createTtlCache', () => {
  it('TTL 内命中缓存，过期后重新加载', async () => {
    const cache = createTtlCache<number>({ ttlMs: 1000 })
    const loader = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2)

    expect(await cache.get('a', loader)).toBe(1)
    expect(await cache.get('a', loader)).toBe(1)
    expect(loader).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1001)
    expect(await cache.get('a', loader)).toBe(2)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('并发请求共享同一个 Promise', async () => {
    const cache = createTtlCache<number>({ ttlMs: 1000 })
    let resolve!: (value: number) => void
    const loader = vi.fn(
      () =>
        new Promise<number>(res => {
          resolve = res
        })
    )

    const first = cache.get('a', loader)
    const second = cache.get('a', loader)
    expect(loader).toHaveBeenCalledTimes(1)
    resolve(42)
    await expect(Promise.all([first, second])).resolves.toEqual([42, 42])
  })

  it('加载失败不会写入缓存，下次可以重试', async () => {
    const cache = createTtlCache<number>({ ttlMs: 1000 })
    const loader = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(7)

    await expect(cache.get('a', loader)).rejects.toThrow('network')
    expect(cache.peek('a')).toBeNull()
    expect(await cache.get('a', loader)).toBe(7)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('按 LRU 淘汰最久未使用的条目', async () => {
    const cache = createTtlCache<number>({ ttlMs: 60_000, maxEntries: 2 })
    const loader = vi.fn(async (value: number) => value)

    await cache.get('a', () => loader(1))
    await cache.get('b', () => loader(2))
    expect(cache.peek('a')).toBe(1)
    await cache.get('c', () => loader(3))

    expect(cache.peek('a')).toBe(1)
    expect(cache.peek('b')).toBeNull()
    expect(cache.peek('c')).toBe(3)
  })

  it('clear 后清空缓存，并阻止在途旧请求回写', async () => {
    const cache = createTtlCache<number>({ ttlMs: 60_000 })
    let resolve!: (value: number) => void
    const pending = new Promise<number>(res => {
      resolve = res
    })

    const task = cache.get('a', () => pending)
    cache.clear()
    resolve(1)
    await task
    expect(cache.peek('a')).toBeNull()
  })
})
