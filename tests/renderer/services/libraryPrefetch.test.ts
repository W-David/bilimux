import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  ensureTab: vi.fn(),
  fetchCreatedFolderPage: vi.fn(),
  fetchFolderVideoPage: vi.fn(),
  fetchBangumiFollowPage: vi.fn(),
  fetchBangumiEpisodes: vi.fn(),
  fetchVideoDetail: vi.fn(),
  fetchVideoPages: vi.fn()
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

import { prefetchLibraryFirstScreen, resetLibraryPrefetch } from '@renderer/services/libraryPrefetch'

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
