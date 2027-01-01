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
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
}))

import type { ComposEngine } from '@main/core/ComposEngine'
import type ConfigManager from '@main/core/ConfigManager'
import DownloadHistoryStore from '@main/core/DownloadHistoryStore'
import DownloadManager from '@main/core/DownloadManager'
import type HttpClient from '@main/core/HttpClient'

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length, 0)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, payload])
}

function mp4WithIdentity(identity?: unknown): Buffer {
  const ftyp = box('ftyp', Buffer.from('isom'))
  const payload = identity === undefined ? undefined : JSON.stringify(identity)
  const moov = box(
    'moov',
    payload === undefined ? Buffer.alloc(0) : box('udta', box('BLMX', Buffer.from(payload, 'utf8')))
  )
  return Buffer.concat([ftyp, moov])
}

async function flushAsync(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 80))
}

describe('DownloadManager identity skip', () => {
  let rootDir: string
  let outputDir: string
  let store: DownloadHistoryStore

  const makeConfigManager = () =>
    ({
      getStore: () => ({
        'download-config': { outputDir, concurrent: 1, qn: 80, codec: 'avc' }
      })
    }) as unknown as ConfigManager

  const makeTask = (overrides: Partial<DownloadVideoTask> = {}): DownloadVideoTask => ({
    bvid: 'BV1skip001',
    cid: 3001,
    page: 1,
    pages: 1,
    part: '',
    title: 'Skipped Video',
    uname: 'tester',
    folderName: '默认收藏夹',
    kind: 'ugc',
    qn: 80,
    ...overrides
  })

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bilimux-dm-meta-'))
    outputDir = path.join(rootDir, 'downloads')
    await fs.mkdir(outputDir, { recursive: true })
    store = new DownloadHistoryStore(path.join(rootDir, 'downloads.db'))
  })

  afterEach(async () => {
    store.close()
    await fs.rm(rootDir, { recursive: true, force: true })
  })

  it('skips the whole download when existing mp4 identity matches', async () => {
    const task = makeTask()
    const finalPath = path.join(outputDir, 'SkippedVideo.mp4')
    await fs.writeFile(
      finalPath,
      mp4WithIdentity({ v: 1, bvid: task.bvid, cid: task.cid, qn: 80, codec: 'avc', kind: 'ugc' })
    )

    const get = vi.fn()
    const mergeFiles = vi.fn()
    const composEngine = { mergeFiles, applyIdentityMetadata: vi.fn() } as unknown as ComposEngine
    const manager = new DownloadManager({ get } as unknown as HttpClient, makeConfigManager(), composEngine, store)
    const events: Array<Record<string, unknown>> = []
    manager.on('download:item:end', payload => events.push(payload))

    manager.start(task)
    await flushAsync()

    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      bvid: task.bvid,
      cid: task.cid,
      success: true,
      message: '文件已存在，跳过下载',
      outputPath: finalPath
    })
    expect(get).not.toHaveBeenCalled()
    expect(mergeFiles).not.toHaveBeenCalled()
    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).toMatchObject({
      status: 'completed',
      outputPath: finalPath
    })
  })

  it('does not skip legacy files without identity metadata', async () => {
    const task = makeTask({ bvid: 'BV1legacy9', cid: 4004 })
    const finalPath = path.join(outputDir, 'SkippedVideo.mp4')
    await fs.writeFile(finalPath, 'old-mp4-bytes')

    const get = vi.fn().mockRejectedValue(new Error('offline'))
    const composEngine = { mergeFiles: vi.fn(), applyIdentityMetadata: vi.fn() } as unknown as ComposEngine
    const manager = new DownloadManager({ get } as unknown as HttpClient, makeConfigManager(), composEngine, store)
    const events: Array<Record<string, unknown>> = []
    manager.on('download:item:end', payload => events.push(payload))

    manager.start(task)
    await flushAsync()

    expect(get).toHaveBeenCalled()
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ success: false })
    expect(await store.getByKey({ bvid: task.bvid, cid: task.cid })).toMatchObject({ status: 'failed' })
    expect(await fs.readFile(finalPath, 'utf8')).toBe('old-mp4-bytes')
  })
})
