import { describe, expect, it } from 'vitest'
import {
  convertStatusToCacheFilter,
  DEFAULT_LIBRARY_CACHE_FILTER,
  isCacheTaskVisible,
  isInvalidFavoriteVideo,
  isLibraryCacheFilter,
  LIBRARY_CACHE_FILTERS,
  matchesLibraryCacheFilter
} from '@shared/library-filter'

describe('LIBRARY_CACHE_FILTERS', () => {
  it('defaults to all, then completed, then pending', () => {
    expect(DEFAULT_LIBRARY_CACHE_FILTER).toBe('all')
    expect(LIBRARY_CACHE_FILTERS.map(option => option.value)).toEqual(['all', 'downloaded', 'undownloaded'])
    expect(LIBRARY_CACHE_FILTERS.map(option => option.label)).toEqual(['全部', '已完成', '待转换'])
  })

  it('accepts only known filter values', () => {
    expect(isLibraryCacheFilter('all')).toBe(true)
    expect(isLibraryCacheFilter('downloaded')).toBe(true)
    expect(isLibraryCacheFilter('undownloaded')).toBe(true)
    expect(isLibraryCacheFilter('downloading')).toBe(false)
    expect(isLibraryCacheFilter('')).toBe(false)
  })
})

describe('matchesLibraryCacheFilter', () => {
  it('keeps every item when the filter is all', () => {
    expect(matchesLibraryCacheFilter('all', 'downloaded')).toBe(true)
    expect(matchesLibraryCacheFilter('all', 'undownloaded')).toBe(true)
  })

  it('keeps only the selected status otherwise', () => {
    expect(matchesLibraryCacheFilter('downloaded', 'downloaded')).toBe(true)
    expect(matchesLibraryCacheFilter('downloaded', 'undownloaded')).toBe(false)
    expect(matchesLibraryCacheFilter('undownloaded', 'undownloaded')).toBe(true)
    expect(matchesLibraryCacheFilter('undownloaded', 'downloaded')).toBe(false)
  })
})

describe('convertStatusToCacheFilter', () => {
  it('treats finished mux as completed only when file is not missing', () => {
    expect(convertStatusToCacheFilter('success')).toBe('downloaded')
    expect(convertStatusToCacheFilter('success', true)).toBe('downloaded')
    expect(convertStatusToCacheFilter('success', false)).toBe('undownloaded')
    expect(convertStatusToCacheFilter('skipped')).toBe('downloaded')
    expect(convertStatusToCacheFilter('skipped', false)).toBe('undownloaded')
    expect(convertStatusToCacheFilter('importing')).toBe('undownloaded')
    expect(convertStatusToCacheFilter('writing')).toBe('undownloaded')
    expect(convertStatusToCacheFilter('scanned')).toBe('undownloaded')
    expect(convertStatusToCacheFilter('fail')).toBe('undownloaded')
  })
})

describe('isCacheTaskVisible', () => {
  it('always shows active convert tasks', () => {
    for (const status of ['waiting', 'preprocess', 'importing', 'writing']) {
      expect(isCacheTaskVisible({ status, sourceExists: false, fileExists: false })).toBe(true)
    }
  })

  it('shows completed/skipped tasks when output file exists', () => {
    expect(isCacheTaskVisible({ status: 'success', outputPath: '/out.mp4', fileExists: true })).toBe(true)
    expect(isCacheTaskVisible({ status: 'skipped', outputPath: '/out.mp4', fileExists: true })).toBe(true)
    expect(isCacheTaskVisible({ status: 'success', outputPath: '/out.mp4' })).toBe(true)
  })

  it('hides completed/skipped/missing tasks when both output and source are gone, keeps when source exists', () => {
    expect(
      isCacheTaskVisible({ status: 'success', outputPath: '/out.mp4', fileExists: false, sourceExists: false })
    ).toBe(false)
    expect(
      isCacheTaskVisible({ status: 'success', outputPath: '/out.mp4', fileExists: false, sourceExists: true })
    ).toBe(true)
    expect(isCacheTaskVisible({ status: 'success', outputPath: '', fileExists: true, sourceExists: false })).toBe(false)
    expect(isCacheTaskVisible({ status: 'missing', sourceExists: false })).toBe(false)
    expect(isCacheTaskVisible({ status: 'missing', sourceExists: true })).toBe(true)
  })

  it('shows scanned/fail/interrupted tasks only when source cache exists', () => {
    for (const status of ['scanned', 'fail', 'interrupted']) {
      expect(isCacheTaskVisible({ status, sourceExists: true })).toBe(true)
      expect(isCacheTaskVisible({ status, sourceExists: false })).toBe(false)
      expect(isCacheTaskVisible({ status })).toBe(false)
    }
  })
})

describe('isInvalidFavoriteVideo', () => {
  it('treats attr 1 or the placeholder title as invalid', () => {
    expect(isInvalidFavoriteVideo({ attr: 1, title: '普通标题' })).toBe(true)
    expect(isInvalidFavoriteVideo({ attr: 0, title: '已失效视频' })).toBe(true)
    expect(isInvalidFavoriteVideo({ attr: 0, title: ' 已失效视频 ' })).toBe(true)
  })

  it('keeps normal videos and tolerates missing input', () => {
    expect(isInvalidFavoriteVideo({ attr: 0, title: '这一眼，像看穿了轮回' })).toBe(false)
    expect(isInvalidFavoriteVideo({ title: '普通标题' })).toBe(false)
    expect(isInvalidFavoriteVideo(null)).toBe(false)
    expect(isInvalidFavoriteVideo(undefined)).toBe(false)
  })
})
