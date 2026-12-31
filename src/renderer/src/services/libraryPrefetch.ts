import {
  BANGUMI_PAGE_SIZE,
  FOLDER_PAGE_SIZE,
  VIDEO_PAGE_SIZE,
  fetchBangumiEpisodes,
  fetchBangumiFollowPage,
  fetchCreatedFolderPage,
  fetchFolderVideoPage,
  fetchVideoDetail
} from '@renderer/services/library'
import { fetchVideoPages } from '@renderer/services/video'
import { useLibraryStore } from '@renderer/store/library'
import type { LibraryTab } from '@renderer/store/library'
import { isDefaultFolder } from '@renderer/utils/media'

/**
 * 片库首屏预加载。
 * 只负责预热：列表数据写入 library store，其余接口通过请求层缓存复用页面后续请求。
 */

let prefetchedMid: number | null = null
let inflight: { mid: number; promise: Promise<void> } | null = null
let generation = 0
let scheduled = false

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
  prefetchedMid = null
  inflight = null
  scheduled = false
}
