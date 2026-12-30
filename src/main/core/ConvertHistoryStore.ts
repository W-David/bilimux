import { ConvertHistoryRecord, ConvertHistoryStatus, VideoTaskInfo } from '@shared/types'
import { app } from 'electron/main'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { VIDEO_INFO_FILE_NAME } from '../config/constants'
import { checkFilesExist } from '../utils'

type HistoryRow = {
  run_id: string
  run_seq: number
  bvid: string
  type: string
  title: string
  uname: string
  group_title: string
  source_dir: string
  cover_url: string
  cover_path: string
  output_path: string | null
  file_size: number
  status: ConvertHistoryStatus
  error_message: string
  duration_ms: number | null
  started_at: number | null
  completed_at: number | null
  updated_at: number
}

type EndArgs = {
  success: boolean
  message: string
  outputPath?: string
  durationMs?: number
  skipped?: boolean
}

export default class ConvertHistoryStore {
  private db: DatabaseSync

  constructor(dbPath = path.join(app.getPath('userData'), 'converts.db')) {
    this.db = new DatabaseSync(dbPath)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS convert_history (
        run_id TEXT NOT NULL,
        run_seq INTEGER NOT NULL DEFAULT 0,
        bvid TEXT NOT NULL PRIMARY KEY,
        type TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        uname TEXT NOT NULL DEFAULT '',
        group_title TEXT NOT NULL DEFAULT '',
        source_dir TEXT NOT NULL DEFAULT '',
        cover_url TEXT NOT NULL DEFAULT '',
        cover_path TEXT NOT NULL DEFAULT '',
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
    // 旧库迁移：补充 run_seq / cover_url / cover_path 列
    const columns = this.db.prepare(`PRAGMA table_info(convert_history)`).all() as { name: string }[]
    if (!columns.some(column => column.name === 'run_seq')) {
      this.db.exec(`ALTER TABLE convert_history ADD COLUMN run_seq INTEGER NOT NULL DEFAULT 0`)
    }
    if (!columns.some(column => column.name === 'cover_url')) {
      this.db.exec(`ALTER TABLE convert_history ADD COLUMN cover_url TEXT NOT NULL DEFAULT ''`)
    }
    if (!columns.some(column => column.name === 'cover_path')) {
      this.db.exec(`ALTER TABLE convert_history ADD COLUMN cover_path TEXT NOT NULL DEFAULT ''`)
    }
    this.reconcile()
  }

  public close(): void {
    this.db.close()
  }

  private sourceMarkerPath(sourceDir: string): string {
    return sourceDir ? path.join(sourceDir, VIDEO_INFO_FILE_NAME) : ''
  }

  private async safeStatSize(filePath: string, fallback: number): Promise<number> {
    try {
      const stat = await fs.promises.stat(filePath)
      return stat.size
    } catch {
      return fallback
    }
  }

  /**
   * 转换开始：写入一条 processing 记录
   */
  public markStarted(runId: string, bv: VideoTaskInfo, outputPath?: string, runSeq = 0): void {
    const now = Date.now()
    this.db
      .prepare(
        `INSERT INTO convert_history
           (run_id, run_seq, bvid, type, title, uname, group_title, source_dir, cover_url, cover_path, output_path, file_size, status, error_message, duration_ms, started_at, completed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'processing', '', NULL, ?, NULL, ?)
         ON CONFLICT(bvid) DO UPDATE SET
           run_id = excluded.run_id,
           run_seq = excluded.run_seq,
           type = excluded.type,
           title = excluded.title,
           uname = excluded.uname,
           group_title = excluded.group_title,
           source_dir = excluded.source_dir,
           cover_url = excluded.cover_url,
           cover_path = excluded.cover_path,
           output_path = excluded.output_path,
           file_size = 0,
           status = 'processing',
           error_message = '',
           duration_ms = NULL,
           started_at = excluded.started_at,
           completed_at = NULL,
           updated_at = excluded.updated_at`
      )
      .run(
        runId,
        runSeq,
        bv.bvid,
        bv.type,
        bv.title,
        bv.uname,
        bv.groupTitle,
        bv.fileInfo.dirPath,
        bv.coverUrl || '',
        bv.coverPath || '',
        outputPath ?? null,
        now,
        now
      )
  }

  /**
   * 转换结束：更新最终状态
   */
  public markEnded(runId: string, bvid: string, args: EndArgs): void {
    const now = Date.now()
    const status: ConvertHistoryStatus = args.skipped ? 'skipped' : args.success ? 'completed' : 'failed'
    let fileSize = 0
    const outputPath = args.outputPath ?? null
    if ((status === 'completed' || status === 'skipped') && outputPath && fs.existsSync(outputPath)) {
      try {
        fileSize = fs.statSync(outputPath).size
      } catch {
        fileSize = 0
      }
    }

    this.db
      .prepare(
        `UPDATE convert_history SET
           run_id = ?,
           output_path = ?,
           file_size = ?,
           status = ?,
           error_message = ?,
           duration_ms = ?,
           completed_at = ?,
           updated_at = ?
         WHERE bvid = ?`
      )
      .run(runId, outputPath, fileSize, status, args.message, args.durationMs ?? null, now, now, bvid)
  }

  /**
   * 查询全部转换历史：按运行开始时间倒序，同一运行内按扫描序号正序
   */
  public async list(): Promise<ConvertHistoryRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT rowid AS id, run_id, run_seq, bvid, type, title, uname, group_title, source_dir, cover_url, cover_path,
                output_path, file_size, status, error_message, duration_ms, started_at, completed_at, updated_at
         FROM convert_history
         ORDER BY
           (SELECT MIN(started_at) FROM convert_history AS h WHERE h.run_id = convert_history.run_id) DESC,
           run_seq ASC,
           rowid DESC`
      )
      .all() as unknown as (HistoryRow & { id: number })[]

    const checkPaths: string[] = []
    for (const row of rows) {
      if (row.output_path) checkPaths.push(row.output_path)
      const marker = this.sourceMarkerPath(row.source_dir)
      if (marker) checkPaths.push(marker)
      if (row.cover_path) checkPaths.push(row.cover_path)
    }

    const existence = await checkFilesExist(checkPaths)
    const now = Date.now()
    const toMissing: number[] = []
    const toCompleted: Array<{ id: number; fileSize: number }> = []
    const records: ConvertHistoryRecord[] = []

    for (const row of rows) {
      const outputExists = row.output_path ? (existence.get(row.output_path) ?? false) : false
      const marker = this.sourceMarkerPath(row.source_dir)
      const sourceExists = marker ? (existence.get(marker) ?? false) : false
      const coverPath = row.cover_path && existence.get(row.cover_path) ? row.cover_path : ''

      if ((row.status === 'completed' || row.status === 'skipped') && !outputExists) {
        toMissing.push(row.id)
        records.push({
          ...this.toRecord(row, outputExists, sourceExists, coverPath),
          status: 'missing',
          fileExists: false,
          updatedAt: now
        })
      } else if (row.status === 'missing' && outputExists) {
        const fileSize = row.file_size > 0 ? row.file_size : await this.safeStatSize(row.output_path ?? '', 0)
        toCompleted.push({ id: row.id, fileSize })
        records.push({
          ...this.toRecord(row, outputExists, sourceExists, coverPath),
          status: 'completed',
          fileSize,
          fileExists: true,
          updatedAt: now
        })
      } else {
        records.push(this.toRecord(row, row.output_path ? outputExists : undefined, sourceExists, coverPath))
      }
    }

    if (toMissing.length > 0 || toCompleted.length > 0) {
      const markMissingStmt = this.db.prepare(
        `UPDATE convert_history SET status = 'missing', updated_at = ? WHERE rowid = ?`
      )
      const markCompletedStmt = this.db.prepare(
        `UPDATE convert_history SET status = 'completed', file_size = ?, updated_at = ? WHERE rowid = ?`
      )
      this.db.exec('BEGIN')
      try {
        for (const id of toMissing) {
          markMissingStmt.run(now, id)
        }
        for (const item of toCompleted) {
          markCompletedStmt.run(item.fileSize, now, item.id)
        }
        this.db.exec('COMMIT')
      } catch (error) {
        this.db.exec('ROLLBACK')
        throw error
      }
    }

    return records
  }

  /**
   * 清空全部转换历史
   */
  public clear(): void {
    this.db.exec('DELETE FROM convert_history')
  }

  public getFinishedBvids(): Set<string> {
    const rows = this.db
      .prepare(`SELECT bvid FROM convert_history WHERE status IN ('completed', 'skipped')`)
      .all() as unknown as { bvid: string }[]
    return new Set(rows.map(row => row.bvid))
  }

  /**
   * 缓存扫描入库：新行写成 scanned；scanned/missing/failed/interrupted 更新目录与元数据，但不改原状态
   */
  public markScanned(bv: VideoTaskInfo, runSeq = 0): boolean {
    const now = Date.now()
    const result = this.db
      .prepare(
        `INSERT INTO convert_history
           (run_id, run_seq, bvid, type, title, uname, group_title, source_dir, cover_url, cover_path, output_path, file_size, status, error_message, duration_ms, started_at, completed_at, updated_at)
         VALUES ('prescan', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, 'scanned', '', NULL, NULL, NULL, ?)
         ON CONFLICT(bvid) DO UPDATE SET
           run_seq = excluded.run_seq,
           type = excluded.type,
           title = excluded.title,
           uname = excluded.uname,
           group_title = excluded.group_title,
           source_dir = excluded.source_dir,
           cover_url = excluded.cover_url,
           cover_path = excluded.cover_path,
           updated_at = excluded.updated_at
         WHERE convert_history.status IN ('scanned', 'missing', 'failed', 'interrupted')`
      )
      .run(
        runSeq,
        bv.bvid,
        bv.type,
        bv.title,
        bv.uname,
        bv.groupTitle,
        bv.fileInfo.dirPath,
        bv.coverUrl || '',
        bv.coverPath || '',
        now
      )
    return result.changes > 0
  }

  public removeStaleScanned(keepBvids: string[]): void {
    if (keepBvids.length === 0) {
      this.db.exec(`DELETE FROM convert_history WHERE status = 'scanned'`)
      return
    }
    const placeholders = keepBvids.map(() => '?').join(', ')
    this.db
      .prepare(`DELETE FROM convert_history WHERE status = 'scanned' AND bvid NOT IN (${placeholders})`)
      .run(...keepBvids)
  }

  public listPendingConvert(): { bvid: string; sourceDir: string; status: ConvertHistoryStatus }[] {
    return this.db
      .prepare(
        `SELECT bvid, source_dir AS sourceDir, status FROM convert_history
         WHERE status IN ('scanned', 'failed', 'interrupted', 'missing')
         ORDER BY run_seq ASC, rowid ASC`
      )
      .all() as unknown as { bvid: string; sourceDir: string; status: ConvertHistoryStatus }[]
  }

  public countWaitingConvert(validSourceBvids?: Set<string>): number {
    const rows = this.db
      .prepare(`SELECT bvid, source_dir FROM convert_history WHERE status IN ('scanned', 'missing')`)
      .all() as unknown as { bvid: string; source_dir: string }[]
    if (validSourceBvids) {
      return rows.filter(row => validSourceBvids.has(row.bvid)).length
    }
    return rows.filter(row => {
      const marker = this.sourceMarkerPath(row.source_dir)
      return Boolean(marker) && fs.existsSync(marker)
    }).length
  }

  public getOutputPath(bvid: string): string | null {
    const row = this.db.prepare(`SELECT output_path FROM convert_history WHERE bvid = ?`).get(bvid) as
      { output_path: string | null } | undefined
    return row?.output_path ?? null
  }

  /**
   * 删除单条转换记录；deleteFile 为 true 时同时删除产物文件
   */
  public remove(bvid: string, deleteFile = false): void {
    if (deleteFile) {
      const target = this.getOutputPath(bvid)
      if (target) {
        try {
          fs.rmSync(target, { force: true })
        } catch {
          // 文件可能已被移动/删除，忽略即可
        }
      }
    }
    this.db.prepare(`DELETE FROM convert_history WHERE bvid = ?`).run(bvid)
  }

  /**
   * 对账：残留的 processing 标记为 interrupted；
   * completed/skipped 产物丢失标记为 missing；missing 产物找回恢复为 completed
   */
  public reconcile(): void {
    const now = Date.now()
    this.db
      .prepare(
        `UPDATE convert_history SET status = 'interrupted', completed_at = ?, updated_at = ?
         WHERE status = 'processing'`
      )
      .run(now, now)

    const rows = this.db
      .prepare(
        `SELECT rowid AS id, output_path, file_size, status FROM convert_history
         WHERE status IN ('completed', 'skipped', 'missing')`
      )
      .all() as unknown as Pick<HistoryRow & { id: number }, 'id' | 'output_path' | 'file_size' | 'status'>[]

    const toMissing: number[] = []
    const toCompleted: Array<{ id: number; fileSize: number }> = []

    for (const row of rows) {
      const exists = row.output_path ? fs.existsSync(row.output_path) : false
      if ((row.status === 'completed' || row.status === 'skipped') && !exists) {
        toMissing.push(row.id)
      } else if (row.status === 'missing' && exists) {
        let nextSize = row.file_size
        if (nextSize <= 0 && row.output_path) {
          try {
            nextSize = fs.statSync(row.output_path).size
          } catch {
            nextSize = 0
          }
        }
        toCompleted.push({ id: row.id, fileSize: nextSize })
      }
    }

    if (toMissing.length > 0 || toCompleted.length > 0) {
      const markMissingStmt = this.db.prepare(
        `UPDATE convert_history SET status = 'missing', updated_at = ? WHERE rowid = ?`
      )
      const markCompletedStmt = this.db.prepare(
        `UPDATE convert_history SET status = 'completed', file_size = ?, updated_at = ? WHERE rowid = ?`
      )
      this.db.exec('BEGIN')
      try {
        for (const id of toMissing) {
          markMissingStmt.run(now, id)
        }
        for (const item of toCompleted) {
          markCompletedStmt.run(item.fileSize, now, item.id)
        }
        this.db.exec('COMMIT')
      } catch (error) {
        this.db.exec('ROLLBACK')
        throw error
      }
    }
  }

  private toRecord(
    row: HistoryRow & { id: number },
    fileExists: boolean | undefined,
    sourceExists: boolean,
    coverPath: string
  ): ConvertHistoryRecord {
    return {
      id: row.id,
      runId: row.run_id,
      runSeq: row.run_seq,
      bvid: row.bvid,
      type: row.type,
      title: row.title,
      uname: row.uname,
      groupTitle: row.group_title,
      sourceDir: row.source_dir,
      coverUrl: row.cover_url || '',
      coverPath,
      outputPath: row.output_path,
      fileSize: row.file_size,
      status: row.status,
      errorMessage: row.error_message,
      durationMs: row.duration_ms,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      updatedAt: row.updated_at,
      fileExists,
      sourceExists
    }
  }
}
