import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RequestCacheStore, { MAX_SINGLE_CACHE_ENTRY_BYTES } from '@main/core/RequestCacheStore'

let rootDir: string
let dbPath: string

beforeEach(() => {
  rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimux-request-cache-'))
  dbPath = path.join(rootDir, 'request-cache.db')
})

afterEach(() => {
  vi.useRealTimers()
  fs.rmSync(rootDir, { recursive: true, force: true })
})

describe('RequestCacheStore', () => {
  it('写入后重新打开仍可读取并统计大小', () => {
    const first = new RequestCacheStore(dbPath)
    first.set('key1', { code: 0, data: { bvid: 'BV1' } }, 10_000)
    first.close()

    const second = new RequestCacheStore(dbPath)
    const stored = second.get<{ code: number; data: { bvid: string } }>('key1')
    expect(stored?.value).toEqual({ code: 0, data: { bvid: 'BV1' } })
    expect(stored?.expiresAt).toBeGreaterThan(Date.now())
    expect(second.stats()).toMatchObject({ entries: 1 })
    expect(second.stats().bytes).toBeGreaterThan(0)
    second.close()
  })

  it('过期的记录读取时删除，启动时也会清理', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const store = new RequestCacheStore(dbPath)
    store.set('expired', { ok: true }, 1000)
    expect(store.get('expired')).toBeDefined()
    vi.advanceTimersByTime(1001)
    expect(store.get('expired')).toBeUndefined()
    expect(store.stats().entries).toBe(0)
    store.close()

    const second = new RequestCacheStore(dbPath)
    second.set('will-expire', { ok: true }, 10)
    vi.advanceTimersByTime(11)
    second.close()
    const third = new RequestCacheStore(dbPath)
    expect(third.stats().entries).toBe(0)
    third.close()
  })

  it('损坏的 JSON 记录视为未命中并删除', () => {
    const store = new RequestCacheStore(dbPath)
    store.set('bad', { ok: true }, 10_000)
    store.close()

    const raw = new DatabaseSync(dbPath)
    raw.prepare(`UPDATE request_cache SET value = ? WHERE key = ?`).run('{bad', 'bad')
    raw.close()

    const reopened = new RequestCacheStore(dbPath)
    expect(reopened.get('bad')).toBeUndefined()
    expect(reopened.stats().entries).toBe(0)
    reopened.close()
  })

  it('超过条数上限时按 LRU 淘汰最久未访问的记录', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const store = new RequestCacheStore(dbPath, { maxEntries: 5, maxBytes: 10_000_000 })
    for (const key of ['1', '2', '3', '4', '5', '6']) {
      vi.advanceTimersByTime(10)
      store.set(key, { key }, 60_000)
    }
    expect(store.stats().entries).toBe(Math.floor(5 * 0.8))
    expect(store.get('1')).toBeUndefined()
    expect(store.get('2')).toBeUndefined()
    expect(store.get('6')).toEqual({ value: { key: '6' }, expiresAt: expect.any(Number) })
    store.close()
  })

  it('超过字节上限时按 LRU 淘汰到目标容量', () => {
    const store = new RequestCacheStore(dbPath, { maxEntries: 100, maxBytes: 200 })
    const payload = { text: 'x'.repeat(80) }
    store.set('a', payload, 60_000)
    store.set('b', payload, 60_000)
    store.set('c', payload, 60_000)
    expect(store.stats().bytes).toBeLessThanOrEqual(Math.floor(200 * 0.8))
    expect(store.get('a')).toBeUndefined()
    expect(store.get('c')).toBeDefined()
    store.close()
  })

  it('超过单条大小上限的记录不写入', () => {
    const store = new RequestCacheStore(dbPath)
    store.set('huge', { text: 'x'.repeat(MAX_SINGLE_CACHE_ENTRY_BYTES + 1) }, 60_000)
    expect(store.stats().entries).toBe(0)
    store.close()
  })

  it('clear 清空全部记录', () => {
    const store = new RequestCacheStore(dbPath)
    store.set('a', { a: 1 }, 60_000)
    store.set('b', { b: 1 }, 60_000)
    store.clear()
    expect(store.stats()).toEqual({ entries: 0, bytes: 0 })
    expect(store.get('a')).toBeUndefined()
    store.close()
  })
})
