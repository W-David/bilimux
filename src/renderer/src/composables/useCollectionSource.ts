import type { CollectionMedia, CollectionSource } from '@shared/types'
import { SKELETON_DELAY_MS } from '@renderer/constants/ui'
import {
  episodeToResource,
  fetchBangumiEpisodes,
  fetchFolderVideoPage,
  VIDEO_PAGE_SIZE,
  type BangumiSeasonMeta
} from '@renderer/services/library'
import { computed, getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'

const MAX_SNAPSHOTS = 30

type CollectionSnapshot = {
  items: CollectionMedia[]
  selectedKey: string
  pn: number
  hasMore: boolean
  seasonMeta: BangumiSeasonMeta | null
}

type FetchResult = {
  items: CollectionMedia[]
  pn: number
  hasMore: boolean
  seasonMeta?: BangumiSeasonMeta | null
}

function sourceKey(source: CollectionSource): string {
  if (source.type === 'bangumi') return `bangumi:${source.catalog}:${source.item.seasonId}`
  return `folder:${source.folder.id}`
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function useCollectionSource(options?: { skeletonDelayMs?: number }) {
  const skeletonDelayMs = options?.skeletonDelayMs ?? SKELETON_DELAY_MS
  const items = ref<CollectionMedia[]>([])
  const selectedKey = ref('')
  const loading = ref(false)
  const loadingMore = ref(false)
  const showSkeleton = ref(false)
  const error = ref('')
  const pn = ref(0)
  const hasMore = ref(false)
  const seasonMeta = ref<BangumiSeasonMeta | null>(null)
  const source: Ref<CollectionSource | null> = ref(null)

  // 按源缓存已加载的列表；LRU 上限防止长时间浏览无限增长
  const snapshots = new Map<string, CollectionSnapshot>()
  let requestSeq = 0
  let skeletonTimer: ReturnType<typeof setTimeout> | null = null

  const selectedItem = computed(() => items.value.find(item => item.key === selectedKey.value) ?? null)

  function clearSkeletonTimer(): void {
    if (!skeletonTimer) return
    clearTimeout(skeletonTimer)
    skeletonTimer = null
  }

  function startLoading(): void {
    loading.value = true
    showSkeleton.value = false
    clearSkeletonTimer()
    skeletonTimer = setTimeout(() => {
      skeletonTimer = null
      if (loading.value) showSkeleton.value = true
    }, skeletonDelayMs)
  }

  function stopLoading(): void {
    loading.value = false
    clearSkeletonTimer()
    showSkeleton.value = false
  }

  function remember(key: string, snapshot: CollectionSnapshot): void {
    snapshots.delete(key)
    snapshots.set(key, { ...snapshot, items: [...snapshot.items] })
    while (snapshots.size > MAX_SNAPSHOTS) {
      const oldest = snapshots.keys().next().value
      if (oldest === undefined) break
      snapshots.delete(oldest)
    }
  }

  async function fetchSource(target: CollectionSource, page: number): Promise<FetchResult> {
    if (target.type === 'bangumi') {
      const season = await fetchBangumiEpisodes(target.item.seasonId)
      const catalog = target.catalog
      return {
        items: season.episodes.map((episode, index) => ({
          key: `ep-${episode.epId}`,
          video: episodeToResource(episode, season.title, season.evaluate, season.upper),
          folderName: season.title,
          kind: 'ogv' as const,
          epId: episode.epId,
          cid: episode.cid,
          ogvCategory: catalog,
          index: index + 1,
          partTitle: episode.longTitle || ''
        })),
        pn: 1,
        hasMore: false,
        seasonMeta: {
          rating: season.rating,
          stats: season.stats,
          areas: season.areas,
          typeName: season.typeName,
          isFinish: season.isFinish,
          total: season.total,
          publishTime: season.publishTime
        }
      }
    }

    const folder = target.folder
    const result = await fetchFolderVideoPage(folder.id, page, VIDEO_PAGE_SIZE)
    return {
      items: result.items.map(video => ({
        key: video.bvid,
        video,
        folderName: folder.title,
        kind: 'ugc' as const
      })),
      pn: page,
      hasMore: result.hasMore,
      seasonMeta: null
    }
  }

  async function loadPage(requestId: number, target: CollectionSource, page: number, append: boolean): Promise<void> {
    try {
      const result = await fetchSource(target, page)
      // 过期响应直接丢弃，避免旧源覆盖新源
      if (requestId !== requestSeq) return

      const nextItems = append ? [...items.value, ...result.items] : result.items
      const keepSelection = append && nextItems.some(item => item.key === selectedKey.value)
      const nextSelectedKey = keepSelection ? selectedKey.value : ''

      // items 和 selectedKey 在同一 tick 提交，预览面板不会看到中间空态
      items.value = nextItems
      pn.value = result.pn
      hasMore.value = result.hasMore
      selectedKey.value = nextSelectedKey
      seasonMeta.value = result.seasonMeta ?? null
      remember(sourceKey(target), {
        items: nextItems,
        selectedKey: nextSelectedKey,
        pn: result.pn,
        hasMore: result.hasMore,
        seasonMeta: seasonMeta.value
      })
    } catch (err) {
      if (requestId !== requestSeq) return
      error.value = errorMessage(err)
    } finally {
      if (requestId === requestSeq) {
        stopLoading()
        loadingMore.value = false
      }
    }
  }

  const open = (next: CollectionSource): void => {
    const requestId = ++requestSeq
    const previousSource = source.value
    const previousKey = previousSource ? sourceKey(previousSource) : ''
    clearSkeletonTimer()
    showSkeleton.value = false
    loadingMore.value = false
    source.value = next
    error.value = ''
    seasonMeta.value = null

    const key = sourceKey(next)
    const cached = snapshots.get(key)
    if (cached) {
      // 命中缓存：立即恢复，不进入 loading、不展示骨架
      loading.value = false
      items.value = cached.items
      selectedKey.value =
        previousKey === key && cached.items.some(item => item.key === selectedKey.value)
          ? selectedKey.value
          : cached.selectedKey
      pn.value = cached.pn
      hasMore.value = cached.hasMore
      seasonMeta.value = cached.seasonMeta ?? null
      snapshots.delete(key)
      snapshots.set(key, cached)
      return
    }

    // 未命中：保留当前列表（若有）直到新数据到达，避免同步清空触发骨架闪烁
    startLoading()
    void loadPage(requestId, next, 1, false)
  }

  const retry = (): void => {
    if (!source.value) return
    open(source.value)
  }

  const loadMore = (): void => {
    if (loading.value || loadingMore.value || !hasMore.value || !source.value) return
    loadingMore.value = true
    void loadPage(requestSeq, source.value, pn.value + 1, true)
  }

  const clear = (): void => {
    requestSeq += 1
    clearSkeletonTimer()
    source.value = null
    items.value = []
    selectedKey.value = ''
    error.value = ''
    pn.value = 0
    hasMore.value = false
    seasonMeta.value = null
    loading.value = false
    loadingMore.value = false
    showSkeleton.value = false
    snapshots.clear()
  }

  if (getCurrentScope()) onScopeDispose(clearSkeletonTimer)

  return {
    items,
    selectedKey,
    selectedItem,
    loading,
    loadingMore,
    showSkeleton,
    error,
    hasMore,
    seasonMeta,
    source,
    open,
    retry,
    loadMore,
    clear
  }
}
