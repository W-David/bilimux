import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { withTransaction } from '../utils/sqlite'

export const DEFAULT_REQUEST_CACHE_MAX_BYTES = 100 * 1024 * 1024
export const DEFAULT_REQUEST_CACHE_MAX_ENTRIES = 3000
export const MAX_SINGLE_CACHE_ENTRY_BYTES = 2 * 1024 * 1024

const EVICT_TARGET_RATIO = 0.8
const TOUCH_INTERVAL_MS = 60_000

export type RequestCacheStoreOptions = {
  maxBytes?: number
  maxEntries?: number
}

export type RequestCacheStats = {
  entries: number
  bytes: number
}

type CacheRow = {
  value: string
  expires_at: number
  accessed_at: number
}

type CacheKeyRow = {
  key: string
  size: number
}

type StatsRow = {
  entries: number
  bytes: number
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS request_cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    size INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    accessed_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_request_cache_expires ON request_cache(expires_at);
  CREATE INDEX IF NOT EXISTS idx_request_cache_accessed ON request_cache(accessed_at);
`

/**
 * 请求层持久化缓存（内存之外的磁盘层）。
 * 与图片缓存 image-cache 分开，默认存放在 userData/request-cache.db。
 */
export default class RequestCacheStore {
  private db: DatabaseSync
  private maxBytes: number
  private maxEntries: number

  constructor(dbPath: string, options?: RequestCacheStoreOptions) {
    this.maxBytes = options?.maxBytes ?? DEFAULT_REQUEST_CACHE_MAX_BYTES
    this.maxEntries = options?.maxEntries ?? DEFAULT_REQUEST_CACHE_MAX_ENTRIES
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true })
    }
    this.db = new DatabaseSync(dbPath)
    this.db.exec(CREATE_TABLE_SQL)
    if (dbPath !== ':memory:') {
      try {
        fs.chmodSync(dbPath, 0o600)
      } catch {
        // 某些平台/文件系统不支持 chmod，忽略即可
      }
    }
    this.cleanupExpired()
    this.enforceLimits()
  }

  public close(): void {
    this.db.close()
  }

  /**
   * 读取未过期缓存；损坏或过期的记录直接删除并视为未命中。
   */
  public get<T>(key: string): { value: T; expiresAt: number } | undefined {
    const row = this.db
      .prepare(`SELECT value, expires_at, accessed_at FROM request_cache WHERE key = ?`)
      .get(key) as unknown as CacheRow | undefined
    if (!row) return undefined

    const now = Date.now()
    if (row.expires_at <= now) {
      this.delete(key)
      return undefined
    }

    try {
      const value = JSON.parse(row.value) as T
      if (now - row.accessed_at > TOUCH_INTERVAL_MS) {
        this.db.prepare(`UPDATE request_cache SET accessed_at = ? WHERE key = ?`).run(now, key)
      }
      return { value, expiresAt: row.expires_at }
    } catch {
      this.delete(key)
      return undefined
    }
  }

  /**
   * 写入缓存；单条过大、TTL 非正数时跳过，写入后按条数/字节上限做 LRU 淘汰。
   */
  public set(key: string, value: unknown, ttlMs: number): void {
    if (ttlMs <= 0) return
    let serialized: string
    try {
      serialized = JSON.stringify(value)
    } catch {
      return
    }
    if (typeof serialized !== 'string') return
    const size = Buffer.byteLength(serialized, 'utf8')
    if (size <= 0 || size > MAX_SINGLE_CACHE_ENTRY_BYTES) return

    const now = Date.now()
    const expiresAt = now + ttlMs
    this.db
      .prepare(
        `INSERT INTO request_cache (key, value, size, expires_at, created_at, accessed_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value = excluded.value,
           size = excluded.size,
           expires_at = excluded.expires_at,
           created_at = excluded.created_at,
           accessed_at = excluded.accessed_at`
      )
      .run(key, serialized, size, expiresAt, now, now)
    this.enforceLimits()
  }

  public delete(key: string): void {
    this.db.prepare(`DELETE FROM request_cache WHERE key = ?`).run(key)
  }

  public clear(): void {
    this.db.exec(`DELETE FROM request_cache`)
  }

  public stats(): RequestCacheStats {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS entries, COALESCE(SUM(size), 0) AS bytes FROM request_cache`)
      .get() as unknown as StatsRow | undefined
    return {
      entries: row?.entries ?? 0,
      bytes: row?.bytes ?? 0
    }
  }

  private cleanupExpired(): void {
    this.db.prepare(`DELETE FROM request_cache WHERE expires_at <= ?`).run(Date.now())
  }

  private enforceLimits(): void {
    const { entries, bytes } = this.stats()
    if (entries <= this.maxEntries && bytes <= this.maxBytes) return

    const targetEntries = Math.floor(this.maxEntries * EVICT_TARGET_RATIO)
    const targetBytes = Math.floor(this.maxBytes * EVICT_TARGET_RATIO)
    const rows = this.db
      .prepare(`SELECT key, size FROM request_cache ORDER BY accessed_at ASC, key ASC`)
      .all() as unknown as CacheKeyRow[]
    const removeStmt = this.db.prepare(`DELETE FROM request_cache WHERE key = ?`)
    let remainingEntries = entries
    let remainingBytes = bytes
    withTransaction(this.db, () => {
      for (const row of rows) {
        if (remainingEntries <= targetEntries && remainingBytes <= targetBytes) break
        removeStmt.run(row.key)
        remainingEntries -= 1
        remainingBytes -= row.size
      }
    })
  }
}
