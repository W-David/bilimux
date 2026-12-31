import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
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

import type { ComposEngine } from '@main/core/ComposEngine'
import type ConfigManager from '@main/core/ConfigManager'
import DownloadHistoryStore from '@main/core/DownloadHistoryStore'
import DownloadManager from '@main/core/DownloadManager'
import type HttpClient from '@main/core/HttpClient'

async function flushAsync(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 20))
}

describe('DownloadManager.cancel', () => {
  let rootDir: string
  let outputDir: string
  let store: DownloadHistoryStore
  let manager: DownloadManager

  const makeConfigManager = () =>
    ({
      getStore: () => ({
        'download-config': {
          outputDir,
          concurrent: 4,
          qn: 80,
          codec: 'avc'
        }
      })
    }) as unknown as ConfigManager

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bilimux-dm-test-'))
    outputDir = path.join(rootDir, 'downloads')
    await fs.mkdir(outputDir, { recursive: true })
    store = new DownloadHistoryStore(path.join(rootDir, 'downloads.db'))
    manager = new DownloadManager({} as HttpClient, makeConfigManager(), {} as ComposEngine, store)
  })

  afterEach(async () => {
    store.close()
    await fs.rm(rootDir, { recursive: true, force: true })
  })

  it('cancels a persisted paused task after restart, removes temp dir and db record, and emits end event', async () => {
    const task: DownloadVideoTask = {
      bvid: 'BV1paused001',
      cid: 1001,
      page: 1,
      pages: 1,
      part: '',
      title: 'Paused Video',
      uname: 'tester',
      folderName: '默认收藏夹',
      coverUrl: 'https://i0.hdslb.com/cover.jpg',
      kind: 'ugc',
      qn: 80
    }
    const tempDir = path.join(outputDir, `.${task.bvid}.${task.cid}.tmp`)
    await fs.mkdir(tempDir, { recursive: true })
    await fs.writeFile(path.join(tempDir, 'video.m4s'), 'partial-video')
    await fs.writeFile(path.join(tempDir, 'audio.m4s'), 'partial-audio')

    store.markStarted(task)
    store.markPaused({ bvid: task.bvid, cid: task.cid })

    const endEvents: unknown[] = []
    manager.on('download:item:end', payload => {
      endEvents.push(payload)
    })

    manager.cancel({ bvid: task.bvid, cid: task.cid })
    await flushAsync()

    await expect(fs.stat(tempDir)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).toBeNull()
    expect(endEvents).toEqual([
      {
        bvid: task.bvid,
        cid: task.cid,
        title: task.title,
        success: false,
        message: '已取消',
        cancelled: true
      }
    ])
  })

  it('does not delete a completed record or output file when no runtime exists in memory', async () => {
    const task: DownloadVideoTask = {
      bvid: 'BV1done00001',
      cid: 2002,
      page: 1,
      pages: 1,
      part: '',
      title: 'Done Video',
      uname: 'tester',
      folderName: '默认收藏夹',
      coverUrl: '',
      kind: 'ugc',
      qn: 80
    }
    const outputFile = path.join(outputDir, 'Done Video.mp4')
    await fs.writeFile(outputFile, 'mp4-bytes')
    store.markStarted(task)
    store.markCompleted({ bvid: task.bvid, cid: task.cid }, outputFile, 9)

    const endEvents: unknown[] = []
    manager.on('download:item:end', payload => {
      endEvents.push(payload)
    })

    manager.cancel({ bvid: task.bvid, cid: task.cid })
    await flushAsync()

    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).not.toBeNull()
    expect(await fs.readFile(outputFile, 'utf8')).toBe('mp4-bytes')
    expect(endEvents).toHaveLength(0)
  })
})
