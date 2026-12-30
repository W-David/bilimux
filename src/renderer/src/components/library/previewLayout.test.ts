import { describe, expect, it } from 'vitest'
import { MAX_UGC_SKELETON_ROWS, resolvePreviewLayout, SEASON_SKELETON_ROWS } from './previewLayout'

describe('resolvePreviewLayout', () => {
  it('单 P UGC 不展示分集区，也不生成分集骨架行', () => {
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: 1, loadedCount: 0 })).toEqual({
      expectedCount: 1,
      isMultiPart: false,
      showEpisodes: false,
      episodeSkeletonCount: 0
    })
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: undefined, loadedCount: 0 })).toEqual({
      expectedCount: 1,
      isMultiPart: false,
      showEpisodes: false,
      episodeSkeletonCount: 0
    })
  })

  it('多 P UGC 在 pagelist 未加载时按列表声明的总分 P 数生成骨架行并封顶', () => {
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: 3, loadedCount: 0 })).toEqual({
      expectedCount: 3,
      isMultiPart: true,
      showEpisodes: true,
      episodeSkeletonCount: 3
    })
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: 30, loadedCount: 0 })).toEqual({
      expectedCount: 30,
      isMultiPart: true,
      showEpisodes: true,
      episodeSkeletonCount: MAX_UGC_SKELETON_ROWS
    })
  })

  it('pagelist 已加载后以实际页数覆盖列表声明值', () => {
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: 10, loadedCount: 2 })).toEqual({
      expectedCount: 2,
      isMultiPart: true,
      showEpisodes: true,
      episodeSkeletonCount: 2
    })
    expect(resolvePreviewLayout({ isSeason: false, declaredCount: 10, loadedCount: 1 })).toEqual({
      expectedCount: 1,
      isMultiPart: false,
      showEpisodes: false,
      episodeSkeletonCount: 0
    })
  })

  it('番剧/影视始终展示分集区，未知集数时默认展示 6 行骨架', () => {
    expect(resolvePreviewLayout({ isSeason: true, declaredCount: 0, loadedCount: 0 })).toEqual({
      expectedCount: 1,
      isMultiPart: false,
      showEpisodes: true,
      episodeSkeletonCount: SEASON_SKELETON_ROWS
    })
  })

  it('番剧已加载集数后按实际数量与声明集数生成骨架行并封顶', () => {
    expect(resolvePreviewLayout({ isSeason: true, declaredCount: 24, loadedCount: 0 })).toEqual({
      expectedCount: 24,
      isMultiPart: true,
      showEpisodes: true,
      episodeSkeletonCount: SEASON_SKELETON_ROWS
    })
    expect(resolvePreviewLayout({ isSeason: true, declaredCount: 24, loadedCount: 2 })).toEqual({
      expectedCount: 2,
      isMultiPart: true,
      showEpisodes: true,
      episodeSkeletonCount: 2
    })
    expect(resolvePreviewLayout({ isSeason: true, declaredCount: 1, loadedCount: 1 })).toEqual({
      expectedCount: 1,
      isMultiPart: false,
      showEpisodes: true,
      episodeSkeletonCount: 1
    })
  })
})
