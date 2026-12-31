import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockEngineCalls: Array<{ videoFile: string; audioFile: string; outputFile: string }> = []

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => os.tmpdir(),
    getPath: () => os.tmpdir()
  }
}))

vi.mock('@main/core/Logger', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }
}))

vi.mock('@main/core/Engine', () => {
  return {
    default: class MockEngine {
      private options: { videoFile: string; audioFile: string; outputFile: string }
      constructor(_binPath: string, options: { videoFile: string; audioFile: string; outputFile: string }) {
        this.options = options
      }
      on() {
        return this
      }
      stop() {}
      async start() {
        mockEngineCalls.push({
          videoFile: this.options.videoFile,
          audioFile: this.options.audioFile,
          outputFile: this.options.outputFile
        })
        await fs.writeFile(this.options.outputFile, 'muxed')
        return { success: true, code: 0 }
      }
      async checkEngine() {
        return true
      }
    }
  }
})

import { ComposEngine, extractCacheDashFileNames, hasObfuscatedM4sHeader } from '@main/core/ComposEngine'
import type ConfigManager from '@main/core/ConfigManager'
import type ConvertHistoryStore from '@main/core/ConvertHistoryStore'
import ProcessQueue from '@main/core/ProcessQueue'

describe('extractCacheDashFileNames', () => {
  it('extracts filenames from data.dash using baseUrl and strips query strings', () => {
    expect(
      extractCacheDashFileNames({
        data: {
          dash: {
            video: [{ baseUrl: 'https://upos.bilivideo.com/path/30080.m4s?e=123&uipk=5' }],
            audio: [{ baseUrl: 'https://upos.bilivideo.com/path/30280.m4s?e=456' }]
          }
        }
      })
    ).toEqual({ videoName: '30080.m4s', audioName: '30280.m4s' })
  })

  it('supports result.dash and snake_case base_url', () => {
    expect(
      extractCacheDashFileNames({
        result: {
          dash: {
            video: [{ base_url: 'https://upos.bilivideo.com/v/1080.m4s?token=abc' }],
            audio: [{ base_url: 'https://upos.bilivideo.com/a/aac.m4s' }]
          }
        }
      })
    ).toEqual({ videoName: '1080.m4s', audioName: 'aac.m4s' })
  })

  it('returns null safely for missing dash, empty arrays, or invalid shapes', () => {
    expect(extractCacheDashFileNames(null)).toBeNull()
    expect(extractCacheDashFileNames({})).toBeNull()
    expect(extractCacheDashFileNames({ data: { dash: { video: [], audio: [] } } })).toBeNull()
    expect(
      extractCacheDashFileNames({
        data: { dash: { video: [{ baseUrl: 'https://upos.bilivideo.com/v.m4s' }], audio: [{}] } }
      })
    ).toBeNull()
    expect(
      extractCacheDashFileNames({
        data: { dash: { video: [{ baseUrl: 'https://upos.bilivideo.com/' }], audio: [{ baseUrl: 'https://x/a.m4s' }] } }
      })
    ).toBeNull()
  })
})

describe('hasObfuscatedM4sHeader', () => {
  let rootDir: string

  beforeEach(async () => {
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bilimux-m4s-'))
  })

  afterEach(async () => {
    await fs.rm(rootDir, { recursive: true, force: true })
  })

  it('returns true for files starting with 9 ASCII zeros', async () => {
    const file = path.join(rootDir, 'obf.m4s')
    await fs.writeFile(file, Buffer.concat([Buffer.from('000000000'), Buffer.from('ftypisom')]))
    expect(await hasObfuscatedM4sHeader(file)).toBe(true)
  })

  it('returns false for standard unobfuscated MP4/ISOBMFF headers', async () => {
    const file = path.join(rootDir, 'clean.m4s')
    await fs.writeFile(file, Buffer.from('\x00\x00\x00\x18ftypisom', 'latin1'))
    expect(await hasObfuscatedM4sHeader(file)).toBe(false)
  })

  it('returns false for files shorter than 9 bytes', async () => {
    const file = path.join(rootDir, 'short.m4s')
    await fs.writeFile(file, Buffer.from('00000'))
    expect(await hasObfuscatedM4sHeader(file)).toBe(false)
  })
})

describe('ComposEngine.mergeFiles', () => {
  let rootDir: string
  let tempDir: string
  let engine: ComposEngine

  beforeEach(async () => {
    mockEngineCalls.length = 0
    rootDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bilimux-merge-'))
    tempDir = path.join(rootDir, 'tmp')
    await fs.mkdir(tempDir, { recursive: true })
    const configManager = {
      context: { platform: process.platform }
    } as unknown as ConfigManager
    engine = new ComposEngine(new ProcessQueue({ concurrency: 1 }), configManager, {} as ConvertHistoryStore)
  })

  afterEach(async () => {
    await fs.rm(rootDir, { recursive: true, force: true })
  })

  it('passes unobfuscated m4s files straight to MP4Box without copying', async () => {
    const videoPath = path.join(tempDir, 'video.m4s')
    const audioPath = path.join(tempDir, 'audio.m4s')
    const outputPath = path.join(rootDir, 'out.mp4')
    await fs.writeFile(videoPath, Buffer.from('\x00\x00\x00\x18ftypisom', 'latin1'))
    await fs.writeFile(audioPath, Buffer.from('\x00\x00\x00\x18ftypdash', 'latin1'))

    const progresses: Array<[string, number]> = []
    await engine.mergeFiles({
      bvid: 'BV1clean',
      title: 'Clean',
      videoPath,
      audioPath,
      outputPath,
      tempDir,
      onProgress: (type, progress) => progresses.push([type, progress])
    })

    expect(mockEngineCalls).toEqual([{ videoFile: videoPath, audioFile: audioPath, outputFile: outputPath }])
    await expect(fs.stat(path.join(tempDir, 'video.mp4'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(fs.stat(path.join(tempDir, 'audio.mp3'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(progresses).toEqual([
      ['preprocess', 0],
      ['preprocess', 50],
      ['preprocess', 100]
    ])
  })

  it('transforms obfuscated m4s files by stripping the 9-byte header before muxing', async () => {
    const videoPath = path.join(tempDir, 'video.m4s')
    const audioPath = path.join(tempDir, 'audio.m4s')
    const outputPath = path.join(rootDir, 'out.mp4')
    await fs.writeFile(videoPath, Buffer.from('000000000VIDEO_PAYLOAD'))
    await fs.writeFile(audioPath, Buffer.from('000000000AUDIO_PAYLOAD'))

    await engine.mergeFiles({
      bvid: 'BV1obf',
      title: 'Obfuscated',
      videoPath,
      audioPath,
      outputPath,
      tempDir
    })

    const expectedVideo = path.join(tempDir, 'video.mp4')
    const expectedAudio = path.join(tempDir, 'audio.mp3')
    expect(mockEngineCalls).toEqual([{ videoFile: expectedVideo, audioFile: expectedAudio, outputFile: outputPath }])
    expect(await fs.readFile(expectedVideo, 'utf8')).toBe('VIDEO_PAYLOAD')
    expect(await fs.readFile(expectedAudio, 'utf8')).toBe('AUDIO_PAYLOAD')
  })
})
