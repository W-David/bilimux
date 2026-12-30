import { DownloadHistoryRecord, DownloadHistoryStatus, DownloadTaskKey, DownloadVideoTask } from '@shared/types'
import { app } from 'electron/main'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { checkFilesExist } from '../utils'

type HistoryRow = {
  bvid: string
  cid: number
  page: number
  part: string
  title: string
  folder_name: string
  cover: string
  output_path: string | null
  file_size: number
  status: DownloadHistoryStatus
  downloaded_at: number | null
  updated_at: number
  task_json: string
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS download_history (
    bvid TEXT NOT NULL,
    cid INTEGER NOT NULL,
    page INTEGER NOT NULL DEFAULT 1,
    part TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    folder_name TEXT NOT NULL DEFAULT '',
    cover TEXT NOT NULL DEFAULT '',
    output_path TEXT,
    file_size INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'downloading',
    downloaded_at INTEGER,
    updated_at INTEGER NOT NULL,
    task_json TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (bvid, cid)
  )
`

export default class DownloadHistoryStore {
  private db: DatabaseSync

  constructor(dbPath = path.join(app.getPath('userData'), 'downloads.db')) {
    this.db = new DatabaseSync(dbPath)
    this.db.exec(CREATE_TABLE_SQL)
    this.migrateToCidPrimaryKey()
    this.ensureCoverColumn()
    this.ensureTaskJsonColumn()
    this.reconcile()
  }

  public close(): void {
    this.db.close()
  }

  /**
   * 旧库主键只有 bvid，迁移为 (bvid, cid)；旧记录 cid=0
   */
  private migrateToCidPrimaryKey(): void {
    const columns = this.db.prepare(`PRAGMA table_info(download_history)`).all() as { name: string }[]
    if (columns.some(column => column.name === 'cid')) return

    this.db.exec('BEGIN')
    try {
      this.db.exec(`
        CREATE TABLE download_history_v2 (
          bvid TEXT NOT NULL,
          cid INTEGER NOT NULL,
          page INTEGER NOT NULL DEFAULT 1,
          part TEXT NOT NULL DEFAULT '',
          title TEXT NOT NULL DEFAULT '',
          folder_name TEXT NOT NULL DEFAULT '',
          output_path TEXT,
          file_size INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'downloading',
          downloaded_at INTEGER,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (bvid, cid)
        )
      `)
      this.db.exec(`
        INSERT INTO download_history_v2 (
          bvid, cid, page, part, title, folder_name, output_path, file_size, status, downloaded_at, updated_at
        )
        SELECT bvid, 0, 1, '', title, folder_name, output_path, file_size, status, downloaded_at, updated_at
        FROM download_history
      `)
      this.db.exec('DROP TABLE download_history')
      this.db.exec('ALTER TABLE download_history_v2 RENAME TO download_history')
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private ensureCoverColumn(): void {
    const columns = this.db.prepare(`PRAGMA table_info(download_history)`).all() as { name: string }[]
    if (columns.some(column => column.name === 'cover')) return
    this.db.exec(`ALTER TABLE download_history ADD COLUMN cover TEXT NOT NULL DEFAULT ''`)
  }

  private ensureTaskJsonColumn(): void {
    const columns = this.db.prepare(`PRAGMA table_info(download_history)`).all() as { name: string }[]
    if (columns.some(column => column.name === 'task_json')) return
    this.db.exec(`ALTER TABLE download_history ADD COLUMN task_json TEXT NOT NULL DEFAULT ''`)
  }

  private serializeTask(task: DownloadVideoTask): string {
    return JSON.stringify({
      bvid: task.bvid,
      cid: task.cid,
      page: task.page,
      pages: task.pages,
      part: task.part,
      title: task.title,
      uname: task.uname,
      folderName: task.folderName,
      coverUrl: task.coverUrl,
      kind: task.kind,
      epId: task.epId,
      ogvCategory: task.ogvCategory,
      qn: task.qn
    } satisfies DownloadVideoTask)
  }

  private parseStoredTask(row: HistoryRow): DownloadVideoTask {
    if (row.task_json) {
      try {
        const parsed = JSON.parse(row.task_json) as Partial<DownloadVideoTask>
        if (parsed.bvid && Number.isFinite(parsed.cid) && (parsed.cid ?? 0) > 0) {
          return {
            bvid: parsed.bvid,
            cid: Number(parsed.cid),
            page: parsed.page && parsed.page > 0 ? parsed.page : row.page || 1,
            pages: parsed.pages && parsed.pages > 0 ? parsed.pages : row.page || 1,
            part: parsed.part || row.part || '',
            title: parsed.title || row.title,
            uname: parsed.uname || '',
            folderName: parsed.folderName || row.folder_name,
            coverUrl: parsed.coverUrl || row.cover || '',
            kind: parsed.kind,
            epId: parsed.epId,
            ogvCategory: parsed.ogvCategory,
            qn: parsed.qn
          }
        }
      } catch {
        // fall through to row fields
      }
    }
    return {
      bvid: row.bvid,
      cid: row.cid,
      page: row.page || 1,
      pages: row.page || 1,
      part: row.part || '',
      title: row.title,
      uname: '',
      folderName: row.folder_name,
      coverUrl: row.cover || ''
    }
  }

  /**
   * 下载开始：写入/重置一条 downloading 记录
   */
  public markStarted(task: DownloadVideoTask): void {
    const now = Date.now()
    this.db.exec('BEGIN')
    try {
      if (task.cid !== 0) {
        this.db.prepare(`DELETE FROM download_history WHERE bvid = ? AND cid = 0`).run(task.bvid)
      }
      this.db
        .prepare(
          `INSERT INTO download_history (
             bvid, cid, page, part, title, folder_name, cover, output_path, file_size, status, downloaded_at, updated_at, task_json
           )
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 'downloading', NULL, ?, ?)
           ON CONFLICT(bvid, cid) DO UPDATE SET
             page = excluded.page,
             part = excluded.part,
             title = excluded.title,
             folder_name = excluded.folder_name,
             cover = excluded.cover,
             output_path = NULL,
             file_size = 0,
             status = 'downloading',
             downloaded_at = NULL,
             updated_at = excluded.updated_at,
             task_json = excluded.task_json`
        )
        .run(
          task.bvid,
          task.cid,
          task.page,
          task.part,
          task.title,
          task.folderName,
          task.coverUrl || '',
          now,
          this.serializeTask(task)
        )
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  /**
   * 下载完成：记录最终路径与大小
   */
  public markCompleted(key: DownloadTaskKey, outputPath: string, fileSize: number): void {
    const now = Date.now()
    this.db
      .prepare(
        `INSERT INTO download_history (
           bvid, cid, page, part, title, folder_name, output_path, file_size, status, downloaded_at, updated_at
         )
         VALUES (?, ?, 1, '', '', '', ?, ?, 'completed', ?, ?)
         ON CONFLICT(bvid, cid) DO UPDATE SET
           output_path = excluded.output_path,
           file_size = excluded.file_size,
           status = 'completed',
           downloaded_at = excluded.downloaded_at,
           updated_at = excluded.updated_at`
      )
      .run(key.bvid, key.cid, outputPath, fileSize, now, now)
  }

  /**
   * 下载失败：仅更新状态
   */
  public markFailed(key: DownloadTaskKey): void {
    this.updateStatus(key, 'failed')
  }

  /**
   * 用户暂停：保留半成品，重启后仍可恢复
   */
  public markPaused(key: DownloadTaskKey): void {
    this.updateStatus(key, 'paused')
  }

  /**
   * 读取暂停中的任务快照，供重启后 resume 重建 runtime
   */
  public readPausedTask(key: DownloadTaskKey): DownloadVideoTask | null {
    const row = this.db
      .prepare(
        `SELECT bvid, cid, page, part, title, folder_name, cover, output_path, file_size, status, downloaded_at, updated_at, task_json
         FROM download_history
         WHERE bvid = ? AND cid = ?`
      )
      .get(key.bvid, key.cid) as unknown as HistoryRow | undefined
    if (!row || row.status !== 'paused') return null
    return this.parseStoredTask(row)
  }

  /**
   * 按 bvid 批量查询下载历史（含全部分 P），已完成记录附带文件存在性校验
   */
  public async getMany(bvids: string[]): Promise<DownloadHistoryRecord[]> {
    if (bvids.length === 0) return []
    const placeholders = bvids.map(() => '?').join(', ')
    const rows = this.db
      .prepare(
        `SELECT bvid, cid, page, part, title, folder_name, cover, output_path, file_size, status, downloaded_at, updated_at, task_json
         FROM download_history
         WHERE bvid IN (${placeholders})`
      )
      .all(...bvids) as unknown as HistoryRow[]

    return this.toRecords(rows)
  }

  /**
   * 列出全部下载历史
   */
  public async listAll(): Promise<DownloadHistoryRecord[]> {
    const rows = this.db
      .prepare(
        `SELECT bvid, cid, page, part, title, folder_name, cover, output_path, file_size, status, downloaded_at, updated_at, task_json
         FROM download_history
         ORDER BY updated_at DESC`
      )
      .all() as unknown as HistoryRow[]
    return this.toRecords(rows)
  }

  /**
   * 查询单条下载历史
   */
  public async getByKey(key: DownloadTaskKey): Promise<DownloadHistoryRecord | null> {
    const row = this.db
      .prepare(
        `SELECT bvid, cid, page, part, title, folder_name, cover, output_path, file_size, status, downloaded_at, updated_at, task_json
         FROM download_history
         WHERE bvid = ? AND cid = ?`
      )
      .get(key.bvid, key.cid) as unknown as HistoryRow | undefined
    if (!row) return null
    const [record] = await this.syncAndMapRows([row])
    return record ?? null
  }

  public getOutputPath(key: DownloadTaskKey): string | null {
    const row = this.db
      .prepare(`SELECT output_path FROM download_history WHERE bvid = ? AND cid = ?`)
      .get(key.bvid, key.cid) as { output_path: string | null } | undefined
    return row?.output_path ?? null
  }

  /**
   * 删除单集记录；deleteFile 为 true 时同时删除产物文件
   */
  public remove(key: DownloadTaskKey, deleteFile = false): void {
    if (deleteFile) {
      const target = this.getOutputPath(key)
      if (target) {
        try {
          fs.rmSync(target, { force: true })
        } catch {
          // 文件可能已被移动/删除
        }
      }
    }
    this.db.prepare(`DELETE FROM download_history WHERE bvid = ? AND cid = ?`).run(key.bvid, key.cid)
  }

  /**
   * 清空全部下载历史
   */
  public clear(): void {
    this.db.exec('DELETE FROM download_history')
  }

  private async toRecords(rows: HistoryRow[]): Promise<DownloadHistoryRecord[]> {
    return this.syncAndMapRows(rows)
  }

  private async safeStatSize(filePath: string, fallback: number): Promise<number> {
    try {
      const stat = await fs.promises.stat(filePath)
      return stat.size
    } catch {
      return fallback
    }
  }

  private async syncAndMapRows(rows: HistoryRow[]): Promise<DownloadHistoryRecord[]> {
    if (rows.length === 0) return []
    const existence = await checkFilesExist(rows.map(row => row.output_path).filter((p): p is string => Boolean(p)))
    const now = Date.now()
    const toMissing: Array<{ bvid: string; cid: number }> = []
    const toCompleted: Array<{ bvid: string; cid: number; fileSize: number }> = []
    const records: DownloadHistoryRecord[] = []

    for (const row of rows) {
      const exists = row.output_path ? (existence.get(row.output_path) ?? false) : false
      if (row.status === 'completed' && !exists) {
        toMissing.push({ bvid: row.bvid, cid: row.cid })
        records.push({
          ...this.toRecord(row, existence),
          status: 'missing',
          fileExists: false,
          updatedAt: now
        })
      } else if (row.status === 'missing' && exists) {
        const fileSize = row.file_size > 0 ? row.file_size : await this.safeStatSize(row.output_path ?? '', 0)
        toCompleted.push({ bvid: row.bvid, cid: row.cid, fileSize })
        records.push({
          ...this.toRecord(row, existence),
          status: 'completed',
          fileSize,
          downloadedAt: row.downloaded_at ?? now,
          updatedAt: now,
          fileExists: true
        })
      } else {
        records.push(this.toRecord(row, existence))
      }
    }

    if (toMissing.length > 0 || toCompleted.length > 0) {
      const markMissingStmt = this.db.prepare(
        `UPDATE download_history SET status = 'missing', updated_at = ? WHERE bvid = ? AND cid = ?`
      )
      const markCompletedStmt = this.db.prepare(
        `UPDATE download_history
         SET status = 'completed', file_size = ?, downloaded_at = COALESCE(downloaded_at, ?), updated_at = ?
         WHERE bvid = ? AND cid = ?`
      )
      this.db.exec('BEGIN')
      try {
        for (const item of toMissing) {
          markMissingStmt.run(now, item.bvid, item.cid)
        }
        for (const item of toCompleted) {
          markCompletedStmt.run(item.fileSize, now, now, item.bvid, item.cid)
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
   * 对账：残留的 downloading 标为 interrupted；
   * 已完成但文件丢失的降级为 missing，文件找回的恢复为 completed
   */
  public reconcile(): void {
    const now = Date.now()
    this.db
      .prepare(`UPDATE download_history SET status = 'interrupted', updated_at = ? WHERE status = 'downloading'`)
      .run(now)

    const rows = this.db
      .prepare(
        `SELECT bvid, cid, output_path, file_size, status FROM download_history WHERE status IN ('completed', 'missing')`
      )
      .all() as unknown as Pick<HistoryRow, 'bvid' | 'cid' | 'output_path' | 'file_size' | 'status'>[]

    const toMissing: Array<{ bvid: string; cid: number }> = []
    const toCompleted: Array<{ bvid: string; cid: number; fileSize: number }> = []

    for (const row of rows) {
      const exists = row.output_path ? fs.existsSync(row.output_path) : false
      if (row.status === 'completed' && !exists) {
        toMissing.push({ bvid: row.bvid, cid: row.cid })
      } else if (row.status === 'missing' && exists) {
        let size = row.file_size
        if (size <= 0 && row.output_path) {
          try {
            size = fs.statSync(row.output_path).size
          } catch {
            size = 0
          }
        }
        toCompleted.push({ bvid: row.bvid, cid: row.cid, fileSize: size })
      }
    }

    if (toMissing.length > 0 || toCompleted.length > 0) {
      const markMissingStmt = this.db.prepare(
        `UPDATE download_history SET status = 'missing', updated_at = ? WHERE bvid = ? AND cid = ?`
      )
      const markCompletedStmt = this.db.prepare(
        `UPDATE download_history
         SET status = 'completed', file_size = ?, downloaded_at = COALESCE(downloaded_at, ?), updated_at = ?
         WHERE bvid = ? AND cid = ?`
      )
      this.db.exec('BEGIN')
      try {
        for (const item of toMissing) {
          markMissingStmt.run(now, item.bvid, item.cid)
        }
        for (const item of toCompleted) {
          markCompletedStmt.run(item.fileSize, now, now, item.bvid, item.cid)
        }
        this.db.exec('COMMIT')
      } catch (error) {
        this.db.exec('ROLLBACK')
        throw error
      }
    }
  }

  private updateStatus(key: DownloadTaskKey, status: Extract<DownloadHistoryStatus, 'failed' | 'paused'>): void {
    this.db
      .prepare(`UPDATE download_history SET status = ?, updated_at = ? WHERE bvid = ? AND cid = ?`)
      .run(status, Date.now(), key.bvid, key.cid)
  }

  private toRecord(row: HistoryRow, existence: Map<string, boolean>): DownloadHistoryRecord {
    let fileExists: boolean | undefined
    if (row.output_path) {
      fileExists = existence.get(row.output_path) ?? false
    }
    return {
      bvid: row.bvid,
      cid: row.cid,
      page: row.page,
      part: row.part,
      title: row.title,
      folderName: row.folder_name,
      cover: row.cover || '',
      outputPath: row.output_path,
      fileSize: row.file_size,
      status: row.status,
      downloadedAt: row.downloaded_at,
      updatedAt: row.updated_at,
      fileExists
    }
  }
}
