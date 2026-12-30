import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DownloadVideoTask } from '@shared/types'

vi.mock('electron', () => ({
  app: { isPackaged: false, getAppPath: () => os.tmpdir(), getPath: () => os.tmpdir() }
}))

vi.mock('electron/main', () => ({
  app: { getPath: () => os.tmpdir() }
}))

vi.mock('@main/core/Logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}))

import DownloadHistoryStore from '@main/core/DownloadHistoryStore'

function makeTask(overrides: Partial<DownloadVideoTask> = {}): DownloadVideoTask {
  return {
    bvid: 'BV1test00001',
    cid: 12345,
    page: 1,
    pages: 2,
    part: '第1话',
    title: 'Sample Video',
    uname: 'author',
    folderName: '收藏夹',
    coverUrl: 'https://i0.hdslb.com/sample.jpg',
    kind: 'ogv',
    epId: 999,
    ogvCategory: 'bangumi',
    qn: 112,
    ...overrides
  }
}

describe('DownloadHistoryStore', () => {
  let rootDir: string
  let dbPath: string
  let store: DownloadHistoryStore | null

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimux-history-'))
    dbPath = path.join(rootDir, 'downloads.db')
    store = null
  })

  afterEach(() => {
    store?.close()
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('tracks lifecycle transitions and removes only db record unless deleteFile is true', async () => {
    store = new DownloadHistoryStore(dbPath)
    const task = makeTask()
    const file = path.join(rootDir, 'video.mp4')
    fs.writeFileSync(file, 'content-123')

    store.markStarted(task)
    expect((await store.getByKey({ bvid: task.bvid, cid: task.cid }))?.status).toBe('downloading')

    store.markPaused({ bvid: task.bvid, cid: task.cid })
    expect((await store.getByKey({ bvid: task.bvid, cid: task.cid }))?.status).toBe('paused')

    store.markFailed({ bvid: task.bvid, cid: task.cid })
    expect((await store.getByKey({ bvid: task.bvid, cid: task.cid }))?.status).toBe('failed')

    store.markCompleted({ bvid: task.bvid, cid: task.cid }, file, 11)
    const done = await store.getByKey({ bvid: task.bvid, cid: task.cid })
    expect(done?.status).toBe('completed')
    expect(done?.fileExists).toBe(true)

    store.remove({ bvid: task.bvid, cid: task.cid }, false)
    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).toBeNull()
    expect(fs.existsSync(file)).toBe(true)

    store.markStarted(task)
    store.markCompleted({ bvid: task.bvid, cid: task.cid }, file, 11)
    store.remove({ bvid: task.bvid, cid: task.cid }, true)
    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).toBeNull()
    expect(fs.existsSync(file)).toBe(false)
  })

  it('migrates legacy single-PK bvid table to (bvid, cid) and removes cid=0 row when real cid starts', async () => {
    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE download_history (
        bvid TEXT NOT NULL PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        folder_name TEXT NOT NULL DEFAULT '',
        output_path TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'downloading',
        downloaded_at INTEGER,
        updated_at INTEGER NOT NULL
      )
    `)
    legacy
      .prepare(
        `INSERT INTO download_history (bvid, title, folder_name, output_path, file_size, status, downloaded_at, updated_at)
         VALUES (?, ?, ?, NULL, 0, 'paused', NULL, ?)`
      )
      .run('BV1legacy001', 'Legacy Video', 'Old Folder', Date.now())
    legacy.close()

    store = new DownloadHistoryStore(dbPath)
    const migrated = await store.getByKey({ bvid: 'BV1legacy001', cid: 0 })
    expect(migrated?.status).toBe('paused')
    expect(migrated?.title).toBe('Legacy Video')

    store.markStarted(makeTask({ bvid: 'BV1legacy001', cid: 777 }))
    expect(await store.getByKey({ bvid: 'BV1legacy001', cid: 0 })).toBeNull()
    expect((await store.getByKey({ bvid: 'BV1legacy001', cid: 777 }))?.status).toBe('downloading')
  })

  it('reconciles downloading to interrupted, preserves paused, and toggles completed/missing by file existence', async () => {
    store = new DownloadHistoryStore(dbPath)
    const outputFile = path.join(rootDir, 'ep1.mp4')
    fs.writeFileSync(outputFile, 'mp4')

    const dlTask = makeTask({ bvid: 'BV1dl', cid: 1 })
    const pausedTask = makeTask({ bvid: 'BV1pause', cid: 2 })
    const doneTask = makeTask({ bvid: 'BV1done', cid: 3 })

    store.markStarted(dlTask)
    store.markStarted(pausedTask)
    store.markPaused({ bvid: pausedTask.bvid, cid: pausedTask.cid })
    store.markStarted(doneTask)
    store.markCompleted({ bvid: doneTask.bvid, cid: doneTask.cid }, outputFile, 3)

    // 删除文件模拟外部移走
    fs.rmSync(outputFile)
    store.reconcile()

    expect((await store.getByKey({ bvid: 'BV1dl', cid: 1 }))?.status).toBe('interrupted')
    expect((await store.getByKey({ bvid: 'BV1pause', cid: 2 }))?.status).toBe('paused')
    expect((await store.getByKey({ bvid: 'BV1done', cid: 3 }))?.status).toBe('missing')

    // 文件恢复后再次对账应回到 completed
    fs.writeFileSync(outputFile, 'mp4')
    store.reconcile()
    expect((await store.getByKey({ bvid: 'BV1done', cid: 3 }))?.status).toBe('completed')
  })

  it('reads paused task snapshot from task_json and falls back to columns when JSON is corrupt', () => {
    store = new DownloadHistoryStore(dbPath)
    const task = makeTask({ bvid: 'BV1snap', cid: 88 })
    store.markStarted(task)
    store.markPaused({ bvid: task.bvid, cid: task.cid })

    expect(store.readPausedTask({ bvid: 'BV1snap', cid: 88 })).toEqual(task)
    store.close()

    const raw = new DatabaseSync(dbPath)
    raw.prepare(`UPDATE download_history SET task_json = '{bad json' WHERE bvid = ? AND cid = ?`).run('BV1snap', 88)
    raw.close()

    store = new DownloadHistoryStore(dbPath)
    expect(store.readPausedTask({ bvid: 'BV1snap', cid: 88 })).toEqual({
      bvid: 'BV1snap',
      cid: 88,
      page: 1,
      pages: 1,
      part: '第1话',
      title: 'Sample Video',
      uname: '',
      folderName: '收藏夹',
      coverUrl: 'https://i0.hdslb.com/sample.jpg'
    })
  })

  it('persists completed/missing transitions during runtime listAll and getByKey without calling reconcile', async () => {
    store = new DownloadHistoryStore(dbPath)
    const fileA = path.join(rootDir, 'a.mp4')
    const fileB = path.join(rootDir, 'b.mp4')
    fs.writeFileSync(fileA, 'video-a')
    fs.writeFileSync(fileB, 'video-b')

    store.markStarted(makeTask({ bvid: 'BV1a', cid: 1 }))
    store.markCompleted({ bvid: 'BV1a', cid: 1 }, fileA, 7)
    const originalDownloadedAt = (await store.getByKey({ bvid: 'BV1a', cid: 1 }))?.downloadedAt

    store.markStarted(makeTask({ bvid: 'BV1b', cid: 2 }))
    store.markCompleted({ bvid: 'BV1b', cid: 2 }, fileB, 7)

    store.markStarted(makeTask({ bvid: 'BV1dlRun', cid: 3 }))
    store.markStarted(makeTask({ bvid: 'BV1pausedRun', cid: 4 }))
    store.markPaused({ bvid: 'BV1pausedRun', cid: 4 })

    // 外部删除 A、B
    fs.rmSync(fileA)
    fs.rmSync(fileB)

    const afterDelete = await store.listAll()
    expect(afterDelete.find(r => r.bvid === 'BV1a')?.status).toBe('missing')
    expect(afterDelete.find(r => r.bvid === 'BV1a')?.fileExists).toBe(false)
    expect(afterDelete.find(r => r.bvid === 'BV1b')?.status).toBe('missing')
    expect(afterDelete.find(r => r.bvid === 'BV1dlRun')?.status).toBe('downloading')
    expect(afterDelete.find(r => r.bvid === 'BV1pausedRun')?.status).toBe('paused')

    // 验证已落库
    const raw = new DatabaseSync(dbPath)
    expect(
      (raw.prepare(`SELECT status FROM download_history WHERE bvid = ?`).get('BV1a') as { status: string }).status
    ).toBe('missing')
    raw.close()

    // 文件 A 放回原位置后 getByKey 自动恢复并保留原 downloaded_at
    fs.writeFileSync(fileA, 'video-a')
    const recovered = await store.getByKey({ bvid: 'BV1a', cid: 1 })
    expect(recovered?.status).toBe('completed')
    expect(recovered?.fileExists).toBe(true)
    expect(recovered?.downloadedAt).toBe(originalDownloadedAt)
  })

  it('统计记录缓存大小并在清空后归零', () => {
    store = new DownloadHistoryStore(dbPath)
    expect(store.stats().entries).toBe(0)

    store.markStarted(makeTask())
    const stats = store.stats()
    expect(stats.entries).toBe(1)
    expect(stats.bytes).toBe(fs.statSync(dbPath).size)
    expect(stats.bytes).toBeGreaterThan(0)

    store.clear()
    expect(store.stats().entries).toBe(0)
  })
})
