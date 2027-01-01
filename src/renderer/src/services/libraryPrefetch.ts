import {
  BANGUMI_PAGE_SIZE,
  FOLDER_PAGE_SIZE,
  VIDEO_PAGE_SIZE,
  clearLibraryPrefetchCaches,
  fetchBangumiEpisodes,
  fetchBangumiFollowPage,
  fetchCreatedFolderPage,
  fetchFolderVideoPage,
  fetchVideoDetail
} from '@renderer/services/library'
import { fetchVideoPages } from '@renderer/services/video'
import { useDownloadStore } from '@renderer/store/download'
import { useLibraryStore } from '@renderer/store/library'
import type { LibraryTab } from '@renderer/store/library'
import { isDefaultFolder } from '@renderer/utils/media'
import type { DownloadQualitiesQuery } from '@shared/download'
import type { BangumiFollowItem, BiliVideoPage, FavoriteResource } from '@shared/types'

/**
 * 片库首屏预加载。
 * 只负责预热：列表数据写入 library store，其余接口通过请求层缓存复用页面后续请求。
 */

let prefetchedMid: number | null = null
let inflight: { mid: number; promise: Promise<void> } | null = null
let generation = 0
let scheduled = false
let hoverGeneration = 0

/** 清晰度预取的去重窗口：与主进程 60s 缓存错开，避免反复悬停重复 IPC */
const QUALITY_PREFETCH_TTL_MS = 45_000
const MAX_HOVER_PREFETCHES = 2
const prefetchedQualityAt = new Map<string, number>()
const hoverTasks = new Map<string, Promise<void>>()
const hoverQueue: Array<() => void> = []
let activeHoverPrefetches = 0

function isStale(gen: number): boolean {
  return gen !== generation
}

function ensureTabQuietly(tab: LibraryTab): void {
  void useLibraryStore()
    .ensureTab(tab)
    .catch(() => {})
}

async function prefetchCreatedBranch(mid: number, gen: number): Promise<void> {
  try {
    ensureTabQuietly('created')
    const folderPage = await fetchCreatedFolderPage(mid, 1, FOLDER_PAGE_SIZE)
    if (isStale(gen)) return

    const folder = folderPage.items.find(isDefaultFolder) ?? folderPage.items[0]
    if (!folder) return

    const videoPage = await fetchFolderVideoPage(folder.id, 1, VIDEO_PAGE_SIZE)
    if (isStale(gen)) return

    const firstVideo = videoPage.items[0]
    if (!firstVideo) return

    await Promise.allSettled([fetchVideoDetail(firstVideo.bvid), fetchVideoPages(firstVideo.bvid)])
  } catch {
    // 预加载失败保持安静，页面进入时会走自己的加载/重试逻辑
  }
}

async function prefetchFollowBranch(mid: number, type: 1 | 2, gen: number): Promise<void> {
  try {
    ensureTabQuietly(type === 1 ? 'bangumi' : 'cinema')
    const page = await fetchBangumiFollowPage(mid, type, 1, BANGUMI_PAGE_SIZE)
    if (isStale(gen)) return

    const first = page.items[0]
    if (!first) return
    await fetchBangumiEpisodes(first.seasonId)
  } catch {
    // 同上：失败不影响其他分支和页面正常加载
  }
}

async function runPrefetch(mid: number, gen: number): Promise<void> {
  await Promise.all([
    prefetchCreatedBranch(mid, gen),
    prefetchFollowBranch(mid, 1, gen),
    prefetchFollowBranch(mid, 2, gen)
  ])
}

/**
 * 预加载片库首屏：
 * - 收藏夹第一页 + 默认收藏夹第一页 + 第一个视频详情/分P
 * - 追番第一页 + 第一个条目的分集
 * - 追剧第一页 + 第一个条目的分集
 *
 * 同一账号在一次会话内只执行一次；退出登录/切换账号时 reset。
 */
export function prefetchLibraryFirstScreen(mid: number, options?: { force?: boolean }): Promise<void> {
  if (!Number.isFinite(mid) || mid <= 0) return Promise.resolve()
  if (!options?.force && prefetchedMid === mid) return Promise.resolve()
  if (inflight && inflight.mid === mid && !options?.force) return inflight.promise

  const gen = ++generation
  const promise = runPrefetch(mid, gen).finally(() => {
    if (gen === generation && inflight?.mid === mid) inflight = null
    if (gen === generation) prefetchedMid = mid
  })
  inflight = { mid, promise }
  return promise
}

/** 首屏绘制完成后在空闲时触发，避免和首帧渲染争抢资源 */
export function scheduleLibraryPrefetch(mid: number): void {
  if (!Number.isFinite(mid) || mid <= 0) return
  if (prefetchedMid === mid || inflight?.mid === mid || scheduled) return
  scheduled = true
  const gen = generation
  const run = (): void => {
    scheduled = false
    if (isStale(gen)) return
    void prefetchLibraryFirstScreen(mid)
  }
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 1200 })
  } else {
    setTimeout(run, 120)
  }
}

/** 退出登录、会话失效或切换账号时清理预加载状态 */
export function resetLibraryPrefetch(): void {
  generation += 1
  hoverGeneration += 1
  prefetchedMid = null
  inflight = null
  scheduled = false
  hoverTasks.clear()
  prefetchedQualityAt.clear()
  const queued = hoverQueue.splice(0)
  for (const start of queued) start()
  clearLibraryPrefetchCaches()
}

function shouldSkipHoverPrefetch(): boolean {
  if (typeof navigator === 'undefined') return false
  if (navigator.onLine === false) return true
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return connection?.saveData === true
}

function runHoverSlot(task: () => Promise<void>, gen: number): Promise<void> {
  return new Promise<void>(resolve => {
    const start = (): void => {
      if (gen !== hoverGeneration) {
        resolve()
        return
      }
      activeHoverPrefetches += 1
      let result: Promise<void>
      try {
        result = task()
      } catch {
        result = Promise.resolve()
      }
      void result
        .catch(() => {})
        .finally(() => {
          activeHoverPrefetches -= 1
          resolve()
          hoverQueue.shift()?.()
        })
    }
    if (activeHoverPrefetches < MAX_HOVER_PREFETCHES) start()
    else hoverQueue.push(start)
  })
}

function trackHoverTask(key: string, task: () => Promise<void>): Promise<void> {
  const existing = hoverTasks.get(key)
  if (existing) return existing
  const gen = hoverGeneration
  const promise = runHoverSlot(task, gen).finally(() => {
    if (hoverTasks.get(key) === promise) hoverTasks.delete(key)
  })
  hoverTasks.set(key, promise)
  return promise
}

async function prefetchQualities(query: DownloadQualitiesQuery): Promise<void> {
  const key = `${query.kind ?? 'ugc'}:${query.bvid}:${query.cid}:${query.epId ?? ''}`
  const now = Date.now()
  if (now - (prefetchedQualityAt.get(key) ?? 0) < QUALITY_PREFETCH_TTL_MS) return
  prefetchedQualityAt.set(key, now)
  try {
    await useDownloadStore().loadQualities(query)
  } catch {
    prefetchedQualityAt.delete(key)
  }
}

/**
 * 收藏视频悬停预加载：详情 + 分P + 首P清晰度。
 * 点击后预览面板会复用同一份缓存/在途请求，不会重复请求。
 */
export function prefetchVideoOnHover(video: FavoriteResource): Promise<void> {
  if (!video?.bvid || shouldSkipHoverPrefetch()) return Promise.resolve()
  const bvid = video.bvid
  return trackHoverTask(`ugc:${bvid}`, async () => {
    const downloadStore = useDownloadStore()
    const pagesTask = downloadStore.loadPages(bvid).catch((): BiliVideoPage[] => [])
    await Promise.all([
      fetchVideoDetail(bvid).catch(() => undefined),
      pagesTask.then(pages => {
        const cid = pages[0]?.cid
        if (cid) return prefetchQualities({ bvid, cid, kind: 'ugc' })
        return undefined
      })
    ])
  })
}

/**
 * 番剧 / 剧集悬停预加载：分集列表 + 首集清晰度。
 */
export function prefetchBangumiOnHover(item: BangumiFollowItem): Promise<void> {
  if (!item?.seasonId || shouldSkipHoverPrefetch()) return Promise.resolve()
  const seasonId = item.seasonId
  return trackHoverTask(`bangumi:${seasonId}`, async () => {
    try {
      const season = await fetchBangumiEpisodes(seasonId)
      const first = season.episodes.find(episode => Number(episode.cid) > 0)
      if (!first) return
      await prefetchQualities({ bvid: first.bvid, cid: first.cid, kind: 'ogv', epId: first.epId })
    } catch {
      // 预加载失败保持安静，点击时会走正常的加载/错误提示
    }
  })
}
