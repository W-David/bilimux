import type { DatabaseSync } from 'node:sqlite'

const IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

/** 在同步 SQLite 上执行事务，异常时回滚并继续抛出 */
export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

/** 判断表是否存在指定列（用于旧库迁移） */
export function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  if (!IDENTIFIER_RE.test(table)) {
    throw new Error(`Invalid table name: ${table}`)
  }
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return columns.some(item => item.name === column)
}
