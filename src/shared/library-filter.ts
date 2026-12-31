export const LIBRARY_CACHE_FILTERS = [
  { value: 'all', label: '全部' },
  { value: 'downloaded', label: '已完成' },
  { value: 'undownloaded', label: '待转换' }
] as const

export type LibraryCacheFilter = (typeof LIBRARY_CACHE_FILTERS)[number]['value']

export const DEFAULT_LIBRARY_CACHE_FILTER: LibraryCacheFilter = 'all'

export type LibraryCacheStatus = 'downloaded' | 'undownloaded'

export function isLibraryCacheFilter(value: unknown): value is LibraryCacheFilter {
  return LIBRARY_CACHE_FILTERS.some(option => option.value === value)
}

export function matchesLibraryCacheFilter(filter: LibraryCacheFilter, status: LibraryCacheStatus): boolean {
  if (filter === 'all') return true
  return filter === status
}

const CONVERT_DONE = new Set(['success', 'skipped'])
const CONVERT_ACTIVE = new Set(['waiting', 'preprocess', 'importing', 'writing'])

export function convertStatusToCacheFilter(status: string, fileExists?: boolean): LibraryCacheStatus {
  return CONVERT_DONE.has(status) && fileExists !== false ? 'downloaded' : 'undownloaded'
}

export function isCacheTaskVisible(task: {
  status: string
  outputPath?: string
  fileExists?: boolean
  sourceExists?: boolean
}): boolean {
  if (CONVERT_ACTIVE.has(task.status)) return true
  if (CONVERT_DONE.has(task.status) && Boolean(task.outputPath) && task.fileExists !== false) return true
  return task.sourceExists === true
}

export const INVALID_FAVORITE_TITLE = '已失效视频'

/** 收藏视频是否已失效：attr 非 0（0 正常 / 1 失效）或标题为「已失效视频」 */
export function isInvalidFavoriteVideo(video?: { attr?: number; title?: string } | null): boolean {
  if (!video) return false
  if (video.attr !== undefined && video.attr !== 0) return true
  return (video.title ?? '').trim() === INVALID_FAVORITE_TITLE
}
