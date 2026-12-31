import { fetchFolderVideoPage } from '@renderer/services/library'
import type { FavoriteFolder } from '@shared/types'
import { ref, watch, type Ref } from 'vue'

const MAX_CACHED = 80
const MAX_CONCURRENT = 4

const cache = new Map<number, string[]>()
const pending = new Map<number, Promise<string[]>>()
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

function fallbackCovers(folder: FavoriteFolder): string[] {
  return folder.cover ? [folder.cover] : []
}

export function cachedFolderCovers(folder: FavoriteFolder): string[] {
  return cache.get(folder.id) ?? fallbackCovers(folder)
}

/** 取收藏夹前 3 个视频的真实封面；失败或无内容时回退到收藏夹自带的封面 */
export function loadFolderCovers(folder: FavoriteFolder): Promise<string[]> {
  const id = folder.id
  const cached = cache.get(id)
  if (cached) return Promise.resolve(cached)
  if (folder.media_count <= 0) {
    const fallback = fallbackCovers(folder)
    cache.set(id, fallback)
    return Promise.resolve(fallback)
  }
  const existing = pending.get(id)
  if (existing) return existing

  const task = enqueue(async () => {
    try {
      const page = await fetchFolderVideoPage(id, 1, 5)
      const covers = page.items
        .filter(item => item.title !== '已失效视频')
        .map(item => item.cover)
        .filter((cover): cover is string => Boolean(cover))
        .slice(0, 3)
      return covers.length ? covers : fallbackCovers(folder)
    } catch {
      return fallbackCovers(folder)
    }
  }).then(covers => {
    pending.delete(id)
    if (cache.size >= MAX_CACHED) {
      const first = cache.keys().next().value
      if (first !== undefined) cache.delete(first)
    }
    cache.set(id, covers)
    return covers
  })
  pending.set(id, task)
  return task
}

export function useFolderCovers(getFolder: () => FavoriteFolder): Ref<string[]> {
  const covers = ref<string[]>(fallbackCovers(getFolder()))
  let seq = 0

  watch(
    () => {
      const folder = getFolder()
      return `${folder.id}:${folder.media_count}:${folder.cover || ''}`
    },
    () => {
      const folder = getFolder()
      const current = ++seq
      covers.value = cachedFolderCovers(folder)
      void loadFolderCovers(folder).then(next => {
        if (current === seq) covers.value = next
      })
    },
    { immediate: true }
  )

  return covers
}
