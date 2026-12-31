import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { hasColumn, withTransaction } from '@main/utils/sqlite'

function createDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE sample (id INTEGER PRIMARY KEY, name TEXT)')
  return db
}

describe('withTransaction', () => {
  it('成功时提交并返回结果', () => {
    const db = createDb()
    const result = withTransaction(db, () => {
      db.prepare('INSERT INTO sample (name) VALUES (?)').run('a')
      return 'ok'
    })
    expect(result).toBe('ok')
    expect(db.prepare('SELECT COUNT(*) AS count FROM sample').get()).toEqual({ count: 1 })
    db.close()
  })

  it('异常时回滚并继续抛出', () => {
    const db = createDb()
    expect(() =>
      withTransaction(db, () => {
        db.prepare('INSERT INTO sample (name) VALUES (?)').run('a')
        throw new Error('失败')
      })
    ).toThrow('失败')
    expect(db.prepare('SELECT COUNT(*) AS count FROM sample').get()).toEqual({ count: 0 })
    db.close()
  })
})

describe('hasColumn', () => {
  it('判断列是否存在并校验非法表名', () => {
    const db = createDb()
    expect(hasColumn(db, 'sample', 'name')).toBe(true)
    expect(hasColumn(db, 'sample', 'missing')).toBe(false)
    expect(() => hasColumn(db, 'sample; DROP TABLE sample', 'id')).toThrow('Invalid table name')
    db.close()
  })
})
