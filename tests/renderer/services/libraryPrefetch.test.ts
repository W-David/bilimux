import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  ensureTab: vi.fn(),
  fetchCreatedFolderPage: vi.fn(),
  fetchFolderVideoPage: vi.fn(),
  fetchBangumiFollowPage: vi.fn(),
  fetchBangumiEpisodes: vi.fn(),
  fetchVideoDetail: vi.fn(),
  fetchVideoPages: vi.fn(),
  loadPages: vi.fn(),
  loadQualities: vi.fn()
}))

vi.mock('@renderer/store/library', () => ({
  useLibraryStore: () => ({ ensureTab: mocks.ensureTab })
}))

vi.mock('@renderer/services/library', async importOriginal => {
  const actual = await importOriginal<typeof import('@renderer/services/library')>()
  return {
    ...actual,
    fetchCreatedFolderPage: mocks.fetchCreatedFolderPage,
    fetchFolderVideoPage: mocks.fetchFolderVideoPage,
    fetchBangumiFollowPage: mocks.fetchBangumiFollowPage,
    fetchBangumiEpisodes: mocks.fetchBangumiEpisodes,
    fetchVideoDetail: mocks.fetchVideoDetail
  }
})

vi.mock('@renderer/services/video', () => ({
  fetchVideoPages: mocks.fetchVideoPages
}))

vi.mock('@renderer/store/download', () => ({
  useDownloadStore: () => ({
    loadPages: mocks.loadPages,
    loadQualities: mocks.loadQualities
  })
}))

import type { BangumiFollowItem, FavoriteResource } from '@shared/types'
import {
  prefetchBangumiOnHover,
  prefetchLibraryFirstScreen,
  prefetchVideoOnHover,
  resetLibraryPrefetch
} from '@renderer/services/libraryPrefetch'

const MID = 12345

beforeEach(() => {
  resetLibraryPrefetch()
  vi.clearAllMocks()
  mocks.ensureTab.mockResolvedValue(undefined)
  mocks.fetchCreatedFolderPage.mockResolvedValue({
    items: [
      { id: 22, attr: 22 },
      { id: 11, attr: 0 }
    ],
    hasMore: false
  })
  mocks.fetchFolderVideoPage.mockResolvedValue({ items: [{ bvid: 'BV1' }], hasMore: false })
  mocks.fetchBangumiFollowPage.mockImplementation((_mid: number, type: number) =>
    Promise.resolve({ items: [{ seasonId: type === 1 ? 101 : 202 }], hasMore: false })
  )
  mocks.fetchBangumiEpisodes.mockResolvedValue({} as never)
  mocks.fetchVideoDetail.mockResolvedValue({} as never)
  mocks.fetchVideoPages.mockResolvedValue([])
  mocks.loadPages.mockResolvedValue([{ cid: 99, page: 1, part: 'P1', duration: 10 }])
  mocks.loadQualities.mockResolvedValue([80])
})

describe('prefetchLibraryFirstScreen', () => {
  it('预加载收藏夹第一页、默认收藏夹内容，以及追番追剧第一页和首个分集', async () => {
    await prefetchLibraryFirstScreen(MID)

    expect(mocks.ensureTab).toHaveBeenCalledWith('created')
    expect(mocks.ensureTab).toHaveBeenCalledWith('bangumi')
    expect(mocks.ensureTab).toHaveBeenCalledWith('cinema')
    expect(mocks.fetchCreatedFolderPage).toHaveBeenCalledWith(MID, 1, 20)
    // 默认收藏夹即使在返回列表中不是第一个，也会被选中
    expect(mocks.fetchFolderVideoPage).toHaveBeenCalledWith(11, 1, 20)
    expect(mocks.fetchVideoDetail).toHaveBeenCalledWith('BV1')
    expect(mocks.fetchVideoPages).toHaveBeenCalledWith('BV1')
    expect(mocks.fetchBangumiFollowPage).toHaveBeenCalledWith(MID, 1, 1, 30)
    expect(mocks.fetchBangumiFollowPage).toHaveBeenCalledWith(MID, 2, 1, 30)
    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledWith(101)
    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledWith(202)
  })

  it('空列表时跳过后续依赖请求', async () => {
    mocks.fetchCreatedFolderPage.mockResolvedValue({ items: [], hasMore: false })
    mocks.fetchBangumiFollowPage.mockResolvedValue({ items: [], hasMore: false })

    await prefetchLibraryFirstScreen(MID)

    expect(mocks.fetchFolderVideoPage).not.toHaveBeenCalled()
    expect(mocks.fetchVideoDetail).not.toHaveBeenCalled()
    expect(mocks.fetchVideoPages).not.toHaveBeenCalled()
    expect(mocks.fetchBangumiEpisodes).not.toHaveBeenCalled()
  })

  it('同一账号只执行一次，reset 后允许重新执行', async () => {
    await prefetchLibraryFirstScreen(MID)
    await prefetchLibraryFirstScreen(MID)
    expect(mocks.fetchCreatedFolderPage).toHaveBeenCalledTimes(1)

    resetLibraryPrefetch()
    await prefetchLibraryFirstScreen(MID)
    expect(mocks.fetchCreatedFolderPage).toHaveBeenCalledTimes(2)
  })

  it('单个分支失败不影响其他分支', async () => {
    mocks.fetchCreatedFolderPage.mockRejectedValue(new Error('network error'))

    await expect(prefetchLibraryFirstScreen(MID)).resolves.toBeUndefined()

    expect(mocks.fetchBangumiFollowPage).toHaveBeenCalledWith(MID, 1, 1, 30)
    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledWith(101)
    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledWith(202)
  })

  it('in-flight 期间重复调用复用同一次预加载', async () => {
    let resolveFolders!: (value: { items: { id: number; attr: number }[]; hasMore: boolean }) => void
    mocks.fetchCreatedFolderPage.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveFolders = resolve
        })
    )

    const first = prefetchLibraryFirstScreen(MID)
    const second = prefetchLibraryFirstScreen(MID)
    expect(mocks.fetchCreatedFolderPage).toHaveBeenCalledTimes(1)
    resolveFolders({ items: [{ id: 11, attr: 0 }], hasMore: false })
    await Promise.all([first, second])
    expect(mocks.fetchFolderVideoPage).toHaveBeenCalledTimes(1)
  })

  it('reset 后旧的预加载不再继续链式请求', async () => {
    let resolveFolders!: (value: { items: { id: number; attr: number }[]; hasMore: boolean }) => void
    mocks.fetchCreatedFolderPage.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveFolders = resolve
        })
    )

    const task = prefetchLibraryFirstScreen(MID)
    resetLibraryPrefetch()
    resolveFolders({ items: [{ id: 11, attr: 0 }], hasMore: false })
    await task
    expect(mocks.fetchFolderVideoPage).not.toHaveBeenCalled()
  })
})

describe('hover prefetch', () => {
  it('收藏视频悬停时预加载详情、分P 和首P清晰度', async () => {
    await prefetchVideoOnHover({ bvid: 'BV1' } as FavoriteResource)

    expect(mocks.fetchVideoDetail).toHaveBeenCalledWith('BV1')
    expect(mocks.loadPages).toHaveBeenCalledWith('BV1')
    expect(mocks.loadQualities).toHaveBeenCalledWith({ bvid: 'BV1', cid: 99, kind: 'ugc' })
  })

  it('番剧悬停时预加载分集列表和首集清晰度', async () => {
    mocks.fetchBangumiEpisodes.mockResolvedValue({
      episodes: [
        { cid: 0, bvid: '', epId: 0 },
        { cid: 10, bvid: 'BV2', epId: 7 }
      ]
    })

    await prefetchBangumiOnHover({ seasonId: 101 } as BangumiFollowItem)

    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledWith(101)
    expect(mocks.loadQualities).toHaveBeenCalledWith({ bvid: 'BV2', cid: 10, kind: 'ogv', epId: 7 })
  })

  it('同一视频的重复悬停共享在途预加载任务', async () => {
    let resolvePages!: (value: { cid: number; page: number; part: string; duration: number }[]) => void
    mocks.loadPages.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolvePages = resolve
        })
    )

    const first = prefetchVideoOnHover({ bvid: 'BV1' } as FavoriteResource)
    const second = prefetchVideoOnHover({ bvid: 'BV1' } as FavoriteResource)
    expect(mocks.loadPages).toHaveBeenCalledTimes(1)
    resolvePages([])
    await Promise.all([first, second])
    expect(mocks.fetchVideoDetail).toHaveBeenCalledTimes(1)
  })

  it('预加载失败时静默，不抛出错误', async () => {
    mocks.fetchVideoDetail.mockRejectedValue(new Error('network'))
    mocks.loadPages.mockRejectedValue(new Error('network'))
    mocks.fetchBangumiEpisodes.mockRejectedValue(new Error('network'))

    await expect(prefetchVideoOnHover({ bvid: 'BV1' } as FavoriteResource)).resolves.toBeUndefined()
    await expect(prefetchBangumiOnHover({ seasonId: 101 } as BangumiFollowItem)).resolves.toBeUndefined()
  })
})
