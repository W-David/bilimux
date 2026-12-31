import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VideoTaskInfo } from '@shared/types'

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

import ConvertHistoryStore from '@main/core/ConvertHistoryStore'

function makeVideoTask(dirPath: string, overrides: Partial<VideoTaskInfo> = {}): VideoTaskInfo {
  return {
    type: 'ugc',
    bvid: 'BV1conv00001',
    uname: 'up-author',
    coverUrl: 'https://i0.hdslb.com/cover.jpg',
    coverPath: '',
    title: 'Sample Convert Video',
    groupTitle: '',
    status: 'completed',
    fileInfo: {
      fileName: 'Sample.mp4',
      dirPath,
      filePath: path.join(dirPath, 'Sample.mp4'),
      videoM4sPath: path.join(dirPath, 'video.m4s'),
      audioM4sPath: path.join(dirPath, 'audio.m4s'),
      videoMp4Path: path.join(dirPath, 'video.mp4'),
      audioMp3Path: path.join(dirPath, 'audio.mp3')
    },
    ...overrides
  }
}

function createSourceDir(rootDir: string, name: string): string {
  const dir = path.join(rootDir, name)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'videoInfo.json'), '{}')
  return dir
}

describe('ConvertHistoryStore', () => {
  let rootDir: string
  let dbPath: string
  let store: ConvertHistoryStore | null

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimux-convert-history-'))
    dbPath = path.join(rootDir, 'converts.db')
    store = null
  })

  afterEach(() => {
    store?.close()
    fs.rmSync(rootDir, { recursive: true, force: true })
  })

  it('reconciles processing to interrupted and toggles completed/skipped/missing by output existence', async () => {
    store = new ConvertHistoryStore(dbPath)
    const srcDone = createSourceDir(rootDir, 'src-done')
    const srcSkip = createSourceDir(rootDir, 'src-skip')
    const srcProc = createSourceDir(rootDir, 'src-proc')
    const outDone = path.join(rootDir, 'done.mp4')
    const outSkip = path.join(rootDir, 'skip.mp4')
    fs.writeFileSync(outDone, 'done-bytes')
    fs.writeFileSync(outSkip, 'skip-bytes')

    store.markStarted('run-1', makeVideoTask(srcDone, { bvid: 'BV1done' }), outDone, 0)
    store.markEnded('run-1', 'BV1done', { success: true, message: 'ok', outputPath: outDone })

    store.markStarted('run-1', makeVideoTask(srcSkip, { bvid: 'BV1skip' }), outSkip, 1)
    store.markEnded('run-1', 'BV1skip', { success: true, message: 'skip', outputPath: outSkip, skipped: true })

    store.markStarted('run-1', makeVideoTask(srcProc, { bvid: 'BV1proc' }), path.join(rootDir, 'proc.mp4'), 2)

    fs.rmSync(outDone)
    fs.rmSync(outSkip)
    store.reconcile()

    const afterMissing = await store.list()
    expect(afterMissing.find(r => r.bvid === 'BV1proc')?.status).toBe('interrupted')
    expect(afterMissing.find(r => r.bvid === 'BV1done')?.status).toBe('missing')
    expect(afterMissing.find(r => r.bvid === 'BV1skip')?.status).toBe('missing')

    fs.writeFileSync(outDone, 'restored-bytes')
    fs.writeFileSync(outSkip, 'skip-restored-bytes')
    const raw = new DatabaseSync(dbPath)
    raw.prepare(`UPDATE convert_history SET file_size = 0 WHERE bvid = ?`).run('BV1skip')
    raw.close()
    store.reconcile()

    const afterRestore = await store.list()
    const doneRow = afterRestore.find(r => r.bvid === 'BV1done')
    expect(doneRow?.status).toBe('completed')
    expect(doneRow?.fileExists).toBe(true)
    expect(doneRow?.fileSize).toBe(Buffer.byteLength('done-bytes'))

    const skipRow = afterRestore.find(r => r.bvid === 'BV1skip')
    expect(skipRow?.status).toBe('completed')
    expect(skipRow?.fileExists).toBe(true)
    expect(skipRow?.fileSize).toBe(Buffer.byteLength('skip-restored-bytes'))
  })

  it('syncs output and source existence during runtime list() and keeps processing untouched', async () => {
    store = new ConvertHistoryStore(dbPath)
    const srcA = createSourceDir(rootDir, 'src-a')
    const srcB = createSourceDir(rootDir, 'src-b')
    const srcProc = createSourceDir(rootDir, 'src-proc')
    const outA = path.join(rootDir, 'a.mp4')
    const outB = path.join(rootDir, 'b.mp4')
    fs.writeFileSync(outA, 'video-a')
    fs.writeFileSync(outB, 'video-b')

    store.markStarted('run-1', makeVideoTask(srcA, { bvid: 'BV1a' }), outA, 0)
    store.markEnded('run-1', 'BV1a', { success: true, message: 'ok', outputPath: outA })

    store.markStarted('run-1', makeVideoTask(srcB, { bvid: 'BV1b' }), outB, 1)
    store.markEnded('run-1', 'BV1b', { success: true, message: 'skip', outputPath: outB, skipped: true })

    store.markStarted('run-1', makeVideoTask(srcProc, { bvid: 'BV1proc' }), path.join(rootDir, 'p.mp4'), 2)

    fs.rmSync(outA)
    fs.rmSync(srcA, { recursive: true, force: true })
    fs.rmSync(outB)

    const records = await store.list()
    const recA = records.find(r => r.bvid === 'BV1a')
    const recB = records.find(r => r.bvid === 'BV1b')
    const recProc = records.find(r => r.bvid === 'BV1proc')

    expect(recA?.status).toBe('missing')
    expect(recA?.fileExists).toBe(false)
    expect(recA?.sourceExists).toBe(false)

    expect(recB?.status).toBe('missing')
    expect(recB?.fileExists).toBe(false)
    expect(recB?.sourceExists).toBe(true)

    expect(recProc?.status).toBe('processing')
    expect(recProc?.sourceExists).toBe(true)

    // 验证已写回数据库
    const raw = new DatabaseSync(dbPath)
    expect(
      (raw.prepare(`SELECT status FROM convert_history WHERE bvid = ?`).get('BV1a') as { status: string }).status
    ).toBe('missing')
    raw.close()

    // 放回产物后 runtime list() 自动恢复 completed
    fs.writeFileSync(outB, 'video-b-back')
    const recovered = (await store.list()).find(r => r.bvid === 'BV1b')
    expect(recovered?.status).toBe('completed')
    expect(recovered?.fileExists).toBe(true)
    expect(recovered?.sourceExists).toBe(true)
  })

  it('excludes double-missing rows from countWaitingConvert and updates metadata on missing rows via markScanned', () => {
    store = new ConvertHistoryStore(dbPath)
    const srcAlive = createSourceDir(rootDir, 'alive')
    const srcMoved = createSourceDir(rootDir, 'moved')
    const srcDead = createSourceDir(rootDir, 'dead')
    const outMissing = path.join(rootDir, 'gone.mp4')

    store.markScanned(makeVideoTask(srcAlive, { bvid: 'BV1alive' }), 0)

    store.markStarted('run-1', makeVideoTask(srcDead, { bvid: 'BV1dead' }), outMissing, 1)
    store.markEnded('run-1', 'BV1dead', { success: true, message: 'ok', outputPath: outMissing })
    fs.rmSync(srcDead, { recursive: true, force: true })
    store.reconcile()

    expect(store.countWaitingConvert()).toBe(1)
    expect(store.countWaitingConvert(new Set(['BV1alive']))).toBe(1)
    expect(store.countWaitingConvert(new Set())).toBe(0)

    // markScanned 更新 missing 行的 source_dir 和 title，但保持 status = 'missing'
    const updated = store.markScanned(makeVideoTask(srcMoved, { bvid: 'BV1dead', title: 'Updated Title' }), 2)
    expect(updated).toBe(true)

    const raw = new DatabaseSync(dbPath)
    const row = raw.prepare(`SELECT status, source_dir, title FROM convert_history WHERE bvid = ?`).get('BV1dead') as {
      status: string
      source_dir: string
      title: string
    }
    raw.close()

    expect(row).toEqual({ status: 'missing', source_dir: srcMoved, title: 'Updated Title' })
    expect(store.countWaitingConvert()).toBe(2)
    expect(store.countWaitingConvert(new Set(['BV1alive', 'BV1dead']))).toBe(2)
  })

  it('migrates legacy table without cover_path and returns coverPath only while file exists', async () => {
    const legacy = new DatabaseSync(dbPath)
    legacy.exec(`
      CREATE TABLE convert_history (
        run_id TEXT NOT NULL,
        run_seq INTEGER NOT NULL DEFAULT 0,
        bvid TEXT NOT NULL PRIMARY KEY,
        type TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        uname TEXT NOT NULL DEFAULT '',
        group_title TEXT NOT NULL DEFAULT '',
        source_dir TEXT NOT NULL DEFAULT '',
        cover_url TEXT NOT NULL DEFAULT '',
        output_path TEXT,
        file_size INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'processing',
        error_message TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER,
        started_at INTEGER,
        completed_at INTEGER,
        updated_at INTEGER NOT NULL
      )
    `)
    legacy
      .prepare(
        `INSERT INTO convert_history
           (run_id, run_seq, bvid, type, title, uname, group_title, source_dir, cover_url, output_path, file_size, status, error_message, duration_ms, started_at, completed_at, updated_at)
         VALUES ('run-0', 0, 'BV1old', 'ugc', 'Old', '', '', '', '', NULL, 0, 'scanned', '', NULL, NULL, NULL, ?)`
      )
      .run(Date.now())
    legacy.close()

    store = new ConvertHistoryStore(dbPath)
    const srcDir = createSourceDir(rootDir, 'with-cover')
    const coverFile = path.join(srcDir, 'group.jpg')
    fs.writeFileSync(coverFile, 'img')

    store.markScanned(makeVideoTask(srcDir, { bvid: 'BV1cov', coverPath: coverFile }), 1)
    store.markStarted('run-2', makeVideoTask(srcDir, { bvid: 'BV1start', coverPath: coverFile }), undefined, 2)

    const initial = await store.list()
    expect(initial.find(r => r.bvid === 'BV1old')?.coverPath).toBe('')
    expect(initial.find(r => r.bvid === 'BV1cov')?.coverPath).toBe(coverFile)
    expect(initial.find(r => r.bvid === 'BV1start')?.coverPath).toBe(coverFile)

    fs.rmSync(coverFile)
    const afterDelete = await store.list()
    expect(afterDelete.find(r => r.bvid === 'BV1cov')?.coverPath).toBe('')
    expect(afterDelete.find(r => r.bvid === 'BV1start')?.coverPath).toBe('')
  })

  it('统计记录缓存大小并在清空后归零', () => {
    store = new ConvertHistoryStore(dbPath)
    expect(store.stats().entries).toBe(0)

    const srcDir = createSourceDir(rootDir, 'stats-src')
    store.markStarted('run-stats', makeVideoTask(srcDir, { bvid: 'BV1stats' }), undefined, 0)
    const stats = store.stats()
    expect(stats.entries).toBe(1)
    expect(stats.bytes).toBe(fs.statSync(dbPath).size)
    expect(stats.bytes).toBeGreaterThan(0)

    store.clear()
    expect(store.stats().entries).toBe(0)
  })
})
