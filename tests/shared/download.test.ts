import { describe, expect, it } from 'vitest'
import {
  calculateDownloadBytes,
  calculateDownloadProgress,
  extractDownloadQns,
  isDownloadRecordMissing,
  pickDashAudio,
  pickDashVideo,
  pickPreferredDownloadQn
} from '@shared/download'

describe('extractDownloadQns', () => {
  it('unions dash, accept_quality, support_formats and quality then keeps the whitelist', () => {
    expect(
      extractDownloadQns({
        dash: { video: [{ id: 80 }, { id: 125 }] },
        accept_quality: [16, 80, 116, 120],
        support_formats: [{ quality: 112 }],
        quality: 64
      })
    ).toEqual([16, 64, 80, 112, 116, 120])
  })
})

describe('pickPreferredDownloadQn', () => {
  it('picks the highest available qn that does not exceed the preference', () => {
    expect(pickPreferredDownloadQn([16, 64, 80, 116], 80)).toBe(80)
    expect(pickPreferredDownloadQn([16, 64], 80)).toBe(64)
  })

  it('falls back to the highest available when every qn is above preference', () => {
    expect(pickPreferredDownloadQn([112, 116], 80)).toBe(116)
  })
})

describe('pickDashVideo', () => {
  const streams = [
    { id: 80, codecid: 7, baseUrl: 'avc-80' },
    { id: 80, codecid: 12, baseUrl: 'hevc-80' },
    { id: 116, codecid: 7, baseUrl: 'avc-116' }
  ]

  it('does not take dash.video[0]; it prefers requested qn then codec', () => {
    expect(pickDashVideo(streams, 80, 'hevc')?.baseUrl).toBe('hevc-80')
    expect(pickDashVideo(streams, 80, 'avc')?.baseUrl).toBe('avc-80')
  })
})

describe('pickDashAudio', () => {
  it('picks the highest-bandwidth stream with id <= 30280', () => {
    expect(
      pickDashAudio([
        { id: 30216, bandwidth: 64_000, baseUrl: 'aac-64' },
        { id: 30280, bandwidth: 192_000, baseUrl: 'aac-192' }
      ])?.baseUrl
    ).toBe('aac-192')
  })
})

describe('calculateDownloadProgress', () => {
  it('weights DASH progress by combined bytes rather than 50/50', () => {
    // 100MB video (10MB done) + 5MB audio (5MB done) => 15 / 105 = 14%
    expect(
      calculateDownloadProgress('dash', {
        video: { received: 10, total: 100, completed: false },
        audio: { received: 5, total: 5, completed: true }
      })
    ).toBe(14)
  })

  it('returns 0 while either DASH stream lacks a known total size', () => {
    expect(
      calculateDownloadProgress('dash', {
        video: { received: 0, total: 0, completed: false },
        audio: { received: 5, total: 5, completed: true }
      })
    ).toBe(0)
    expect(
      calculateDownloadProgress('dash', {
        video: { received: 50, total: 100, completed: false }
      })
    ).toBe(0)
  })

  it('uses received bytes as total for completed streams after 416 resume', () => {
    expect(
      calculateDownloadProgress('dash', {
        video: { received: 50, total: 100, completed: false },
        audio: { received: 25, total: 0, completed: true }
      })
    ).toBe(60)
  })

  it('returns 100 when both DASH streams are completed', () => {
    expect(
      calculateDownloadProgress('dash', {
        video: { received: 0, total: 0, completed: true },
        audio: { received: 0, total: 0, completed: true }
      })
    ).toBe(100)
  })

  it('computes single-stream durl progress and handles completed without total', () => {
    expect(calculateDownloadProgress('durl', { durl: { received: 30, total: 120 } })).toBe(25)
    expect(calculateDownloadProgress('durl', { durl: { received: 0, total: 0, completed: true } })).toBe(100)
    expect(calculateDownloadProgress('durl', { durl: { received: 0, total: 0 } })).toBe(0)
  })
})

describe('isDownloadRecordMissing', () => {
  it('detects missing status and completed records lacking an output file', () => {
    expect(isDownloadRecordMissing({ status: 'missing' })).toBe(true)
    expect(isDownloadRecordMissing({ status: 'completed', outputPath: null })).toBe(true)
    expect(isDownloadRecordMissing({ status: 'completed', outputPath: '' })).toBe(true)
    expect(isDownloadRecordMissing({ status: 'completed', outputPath: '/a.mp4', fileExists: false })).toBe(true)
  })

  it('returns false for completed records with existing/unknown file and non-completed states', () => {
    expect(isDownloadRecordMissing({ status: 'completed', outputPath: '/a.mp4', fileExists: true })).toBe(false)
    expect(isDownloadRecordMissing({ status: 'completed', outputPath: '/a.mp4' })).toBe(false)
    for (const status of ['paused', 'downloading', 'failed', 'interrupted', 'cancelled']) {
      expect(isDownloadRecordMissing({ status, outputPath: null, fileExists: false })).toBe(false)
    }
  })
})

describe('calculateDownloadBytes', () => {
  it('sums DASH bytes and only reports total when both streams have total', () => {
    expect(
      calculateDownloadBytes('dash', {
        video: { received: 10, total: 100, completed: false },
        audio: { received: 5, total: 5, completed: true }
      })
    ).toEqual({ received: 15, total: 105 })
    expect(
      calculateDownloadBytes('dash', {
        video: { received: 10, total: 0, completed: false },
        audio: { received: 5, total: 5, completed: true }
      })
    ).toEqual({ received: 15, total: 0 })
  })

  it('handles durl and missing streams', () => {
    expect(calculateDownloadBytes('durl', { durl: { received: 30, total: 120 } })).toEqual({
      received: 30,
      total: 120
    })
    expect(calculateDownloadBytes('durl', { durl: { received: 20, total: 0, completed: true } })).toEqual({
      received: 20,
      total: 20
    })
    expect(calculateDownloadBytes('durl', {})).toEqual({ received: 0, total: 0 })
  })
})
