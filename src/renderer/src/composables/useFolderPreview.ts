import { fetchFolderVideoPage } from '@renderer/services/library'
import { isInvalidFavoriteVideo } from '@shared/library-filter'
import type { FavoriteFolder } from '@shared/types'
import { ref, watch, type Ref } from 'vue'

export type FolderPreview = {
  /** 收藏夹内实际视频封面：按「旧 → 新」排列，最后一张（最上层）为最新视频 */
  covers: string[]
  /** 最上层（最新）视频的名称 */
  videoTitle: string
}

const MAX_STACK = 5
const FETCH_PAGE_SIZE = 10
const MAX_CACHED = 80
const MAX_CONCURRENT = 4

const EMPTY: FolderPreview = { covers: [], videoTitle: '' }
const cache = new Map<number, FolderPreview>()
const pending = new Map<number, Promise<FolderPreview>>()
const queue: Array<() => void> = []
let running = 0

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = (): void => {
      running += 1
      task()
        .then(resolve, reject)
        .finally(() => {
          running -= 1
          queue.shift()?.()
        })
    }
    if (running < MAX_CONCURRENT) start()
    else queue.push(start)
  })
}

async function fetchFolderPreview(folder: FavoriteFolder): Promise<FolderPreview> {
  if (folder.media_count <= 0) return EMPTY
  try {
    const page = await fetchFolderVideoPage(folder.id, 1, FETCH_PAGE_SIZE)
    const valid = page.items.filter(item => !isInvalidFavoriteVideo(item) && Boolean(item.cover)).slice(0, MAX_STACK)
    if (valid.length === 0) return EMPTY
    return {
      covers: valid.map(item => item.cover).reverse(),
      videoTitle: valid[0].title
    }
  } catch {
    return EMPTY
  }
}

function loadFolderPreview(folder: FavoriteFolder): Promise<FolderPreview> {
  const id = folder.id
  const cached = cache.get(id)
  if (cached) return Promise.resolve(cached)
  const existing = pending.get(id)
  if (existing) return existing

  const task = enqueue(() => fetchFolderPreview(folder)).then(preview => {
    pending.delete(id)
    if (cache.size >= MAX_CACHED) {
      const first = cache.keys().next().value
      if (first !== undefined) cache.delete(first)
    }
    cache.set(id, preview)
    return preview
  })
  pending.set(id, task)
  return task
}

export function useFolderPreview(getFolder: () => FavoriteFolder): {
  preview: Ref<FolderPreview>
  loading: Ref<boolean>
} {
  const preview = ref<FolderPreview>(EMPTY)
  const loading = ref(false)
  let seq = 0

  watch(
    () => {
      const folder = getFolder()
      return `${folder.id}:${folder.media_count}`
    },
    () => {
      const folder = getFolder()
      const current = ++seq
      const cached = cache.get(folder.id)
      if (cached) {
        preview.value = cached
        loading.value = false
        return
      }
      preview.value = EMPTY
      if (folder.media_count <= 0) {
        cache.set(folder.id, EMPTY)
        loading.value = false
        return
      }
      loading.value = true
      void loadFolderPreview(folder).then(result => {
        if (current !== seq) return
        preview.value = result
        loading.value = false
      })
    },
    { immediate: true }
  )

  return { preview, loading }
}
