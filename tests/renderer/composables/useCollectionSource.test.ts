import type { BangumiEpisode, CollectionSource, FavoriteFolder, FavoriteResource } from '@shared/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  fetchFolderVideoPage: vi.fn(),
  fetchBangumiEpisodes: vi.fn()
}))

vi.mock('@renderer/services/library', () => ({
  VIDEO_PAGE_SIZE: 20,
  fetchFolderVideoPage: mocks.fetchFolderVideoPage,
  fetchBangumiEpisodes: mocks.fetchBangumiEpisodes,
  episodeToResource: (episode: BangumiEpisode, title: string): FavoriteResource => ({
    id: episode.aid,
    type: 2,
    title: `${title} ${episode.longTitle || episode.title}`,
    cover: episode.cover,
    duration: episode.duration,
    attr: 0,
    bvid: episode.bvid,
    page: 1,
    pubtime: episode.pubTime,
    upper: { mid: 0, name: '', face: '' }
  })
}))

import { useCollectionSource } from '@renderer/composables/useCollectionSource'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function flushAsync(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

function folder(id: number): FavoriteFolder {
  return { id, mid: 1, attr: 0, title: `收藏夹 ${id}`, media_count: 0 }
}

function folderSource(id: number): CollectionSource {
  return { type: 'folder', folder: folder(id) }
}

function video(bvid: string): FavoriteResource {
  return {
    id: Number(bvid.replace(/\D/g, '')) || 0,
    type: 2,
    title: bvid,
    cover: '',
    duration: 60,
    attr: 0,
    bvid,
    upper: { mid: 0, name: '', face: '' }
  }
}

function videoPage(bvids: string[], hasMore = false) {
  return { items: bvids.map(video), hasMore }
}

function episode(epId: number): BangumiEpisode {
  return {
    epId,
    aid: epId,
    bvid: `BV${epId}`,
    cid: epId * 10,
    title: String(epId),
    longTitle: `第${epId}话`,
    cover: '',
    pubTime: 0,
    duration: 60,
    badge: ''
  }
}

function seasonSource(seasonId: number, catalog: 'bangumi' | 'cinema' = 'bangumi'): CollectionSource {
  return {
    type: 'bangumi',
    catalog,
    item: {
      seasonId,
      mediaId: seasonId,
      title: `番剧 ${seasonId}`,
      cover: '',
      squareCover: '',
      badge: '',
      isFinish: 0,
      totalCount: 0,
      newEpIndexShow: '',
      progress: '',
      evaluate: '',
      seasonType: 1
    }
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useCollectionSource', () => {
  it('按源缓存：再次打开同一收藏夹直接恢复，不重复请求也不进入骨架态', async () => {
    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV1'])).mockResolvedValueOnce(videoPage(['BV2']))
    const collection = useCollectionSource()

    collection.open(folderSource(1))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV1'])

    collection.open(folderSource(2))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV2'])

    collection.open(folderSource(1))
    expect(collection.loading.value).toBe(false)
    expect(collection.showSkeleton.value).toBe(false)
    expect(collection.items.value.map(item => item.key)).toEqual(['BV1'])
    expect(collection.selectedKey.value).toBe('')
    expect(collection.selectedItem.value).toBeNull()
    expect(mocks.fetchFolderVideoPage).toHaveBeenCalledTimes(2)
  })

  it('切换未缓存源时保留旧列表，直到新数据到达才原子替换，且不自动选中', async () => {
    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV1']))
    const collection = useCollectionSource()
    collection.open(folderSource(1))
    await flushAsync()

    const pending = deferred<{ items: FavoriteResource[]; hasMore: boolean }>()
    mocks.fetchFolderVideoPage.mockReturnValueOnce(pending.promise)
    collection.open(folderSource(2))

    expect(collection.loading.value).toBe(true)
    expect(collection.items.value.map(item => item.key)).toEqual(['BV1'])
    expect(collection.selectedItem.value).toBeNull()

    pending.resolve(videoPage(['BV9', 'BV10']))
    await flushAsync()

    expect(collection.loading.value).toBe(false)
    expect(collection.items.value.map(item => item.key)).toEqual(['BV9', 'BV10'])
    expect(collection.selectedKey.value).toBe('')
    expect(collection.selectedItem.value).toBeNull()
  })

  it('丢弃过期响应：先发后至的旧源数据不会覆盖当前源', async () => {
    const first = deferred<{ items: FavoriteResource[]; hasMore: boolean }>()
    const second = deferred<{ items: FavoriteResource[]; hasMore: boolean }>()
    mocks.fetchFolderVideoPage.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const collection = useCollectionSource()

    collection.open(folderSource(1))
    collection.open(folderSource(2))

    second.resolve(videoPage(['BV2']))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV2'])
    expect(collection.loading.value).toBe(false)

    first.resolve(videoPage(['BV1']))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV2'])
    expect(collection.selectedKey.value).toBe('')
    expect(collection.selectedItem.value).toBeNull()
    expect(collection.loading.value).toBe(false)
  })

  it('切换源后丢弃旧的加载更多响应', async () => {
    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV1'], true))
    const collection = useCollectionSource()
    collection.open(folderSource(1))
    await flushAsync()

    const append = deferred<{ items: FavoriteResource[]; hasMore: boolean }>()
    mocks.fetchFolderVideoPage.mockReturnValueOnce(append.promise)
    collection.loadMore()
    expect(collection.loadingMore.value).toBe(true)

    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV9']))
    collection.open(folderSource(2))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV9'])

    append.resolve(videoPage(['BV2']))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['BV9'])
    expect(collection.loadingMore.value).toBe(false)
  })

  it('骨架屏延迟展示：请求在阈值内完成不会闪骨架', async () => {
    vi.useFakeTimers()
    const pending = deferred<{ items: FavoriteResource[]; hasMore: boolean }>()
    mocks.fetchFolderVideoPage.mockReturnValueOnce(pending.promise)
    const collection = useCollectionSource()

    collection.open(folderSource(1))
    expect(collection.loading.value).toBe(true)
    expect(collection.showSkeleton.value).toBe(false)

    await vi.advanceTimersByTimeAsync(150)
    expect(collection.showSkeleton.value).toBe(true)

    pending.resolve(videoPage(['BV1']))
    await flushAsync()
    expect(collection.loading.value).toBe(false)
    expect(collection.showSkeleton.value).toBe(false)

    // 缓存命中时即使等待超过阈值也不会进入骨架态
    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV2']))
    collection.open(folderSource(2))
    await flushAsync()
    collection.open(folderSource(1))
    await vi.advanceTimersByTimeAsync(300)
    expect(collection.showSkeleton.value).toBe(false)
  })

  it('番剧按季缓存并保留分集映射', async () => {
    mocks.fetchBangumiEpisodes.mockResolvedValueOnce({
      title: '测试番',
      evaluate: '简介',
      cover: '',
      upper: { mid: 0, name: '', face: '' },
      episodes: [episode(1), episode(2)]
    })
    const collection = useCollectionSource()

    collection.open(seasonSource(100, 'cinema'))
    await flushAsync()
    expect(collection.items.value.map(item => item.key)).toEqual(['ep-1', 'ep-2'])
    expect(collection.items.value[0]).toMatchObject({ epId: 1, cid: 10, ogvCategory: 'cinema', partTitle: '第1话' })
    expect(collection.selectedKey.value).toBe('')
    expect(collection.selectedItem.value).toBeNull()

    collection.open(folderSource(1))
    mocks.fetchFolderVideoPage.mockResolvedValueOnce(videoPage(['BV1']))
    await flushAsync()
    collection.open(seasonSource(100, 'cinema'))

    expect(collection.items.value.map(item => item.key)).toEqual(['ep-1', 'ep-2'])
    expect(collection.loading.value).toBe(false)
    expect(mocks.fetchBangumiEpisodes).toHaveBeenCalledTimes(1)
  })
})
