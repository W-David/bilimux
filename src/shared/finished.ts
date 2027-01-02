import { DOWNLOAD_QN_OPTIONS } from './download'
import { partUnit } from './output-path'
import type { DownloadHistoryRecord } from './types'

export type FinishedSource = 'download' | 'cache'
export type FinishedKind = 'single' | 'multi' | 'ogv-bangumi' | 'ogv-cinema'
export type FinishedTypeFilter = 'all' | 'single' | 'multi' | 'ogv'
export type FinishedSortBy = 'recent' | 'title' | 'size'
export type FinishedSortDir = 'desc' | 'asc'

export type FinishedEpisode = {
  key: string
  index: number
  badge: string
  title: string
  bvid: string
  cid?: number
  outputPath: string
  fileSize: number
  completedAt: number
  qn?: number
  ogvCategory?: 'bangumi' | 'cinema'
}

export type FinishedItem = {
  id: string
  source: FinishedSource
  kind: FinishedKind
  title: string
  subtitle: string
  uname: string
  unameFace: string
  cover: string
  localCoverPath: string
  bvid: string
  unit: 'P' | '话' | '集'
  ogvBadge: string
  totalEpisodes: number
  totalSize: number
  completedAt: number
  qn?: number
  episodes: FinishedEpisode[]
}

export type FinishedCacheInput = {
  bvid: string
  type?: string
  title: string
  uname?: string
  unameFace?: string
  groupTitle?: string
  coverUrl?: string
  coverPath?: string
  outputPath?: string
  fileSize?: number | null
  status: string
  fileExists?: boolean
  sourceExists?: boolean
  completedAt?: number | null
  updatedAt?: number | null
}

const PENDING_CONVERT_STATUS = new Set(['scanned', 'missing', 'fail', 'interrupted'])

/** 清晰度简短角标文本（如 116 -> 1080P60） */
export function qnShortLabel(qn?: number): string {
  if (!qn || !Number.isFinite(qn)) return ''
  if (qn === 116) return '1080P60'
  const matched = DOWNLOAD_QN_OPTIONS.find(option => option.qn === qn)
  return matched ? matched.label : ''
}

/** 统计源文件仍存在、可一键同步转换的本地缓存条目数 */
export function countPendingConvertTasks(
  tasks: readonly Pick<FinishedCacheInput, 'status' | 'sourceExists'>[]
): number {
  let count = 0
  for (const task of tasks) {
    if (task.sourceExists === true && PENDING_CONVERT_STATUS.has(task.status)) {
      count += 1
    }
  }
  return count
}

function firstNonEmpty(values: readonly (string | undefined)[]): string {
  for (const value of values) {
    const trimmed = value?.trim()
    if (trimmed) return trimmed
  }
  return ''
}

function positivePage(page?: number): number {
  return page && Number.isFinite(page) && page > 0 ? Math.trunc(page) : 1
}

function maxPositive(values: readonly (number | undefined)[]): number | undefined {
  let result: number | undefined
  for (const value of values) {
    if (value != null && Number.isFinite(value) && value > 0) {
      result = result == null ? value : Math.max(result, value)
    }
  }
  return result
}

/**
 * 将下载历史记录聚合成「成片 / 下载视频」列表：
 * - 仅保留 status === 'completed' 且产物文件存在的记录
 * - OGV 按分类 + 标题聚合（保留番剧/剧集徽标）
 * - UGC 按 bvid 聚合，多 P 自动合并为合集卡片
 */
export function buildFinishedDownloadItems(records: readonly DownloadHistoryRecord[]): FinishedItem[] {
  const ready = records.filter(
    record => record.status === 'completed' && Boolean(record.outputPath) && record.fileExists !== false
  )
  const buckets = new Map<string, DownloadHistoryRecord[]>()

  for (const record of ready) {
    const key =
      record.kind === 'ogv'
        ? `ogv:${record.ogvCategory || 'bangumi'}:${record.title.trim() || record.folderName.trim() || record.bvid}`
        : `ugc:${record.bvid}`
    const list = buckets.get(key) ?? []
    list.push(record)
    buckets.set(key, list)
  }

  const items: FinishedItem[] = []
  for (const [key, list] of buckets.entries()) {
    const isOgv = list.some(record => record.kind === 'ogv')
    const primary = list[0]
    const uname = firstNonEmpty(list.map(record => record.uname))
    const unameFace = firstNonEmpty(list.map(record => record.unameFace))
    const cover = firstNonEmpty(list.map(record => record.cover))
    const title = firstNonEmpty(list.map(record => record.title)) || primary.folderName || primary.bvid
    const totalSize = list.reduce((sum, record) => sum + Math.max(0, record.fileSize || 0), 0)
    const completedAt = list.reduce((max, record) => Math.max(max, record.downloadedAt ?? record.updatedAt ?? 0), 0)
    const qn = maxPositive(list.map(record => record.qn))

    if (isOgv) {
      const ogvCategory: 'bangumi' | 'cinema' = primary.ogvCategory === 'cinema' ? 'cinema' : 'bangumi'
      const unit = partUnit({ kind: 'ogv', ogvCategory })
      const episodes: FinishedEpisode[] = list
        .map(record => {
          const index = positivePage(record.page)
          const badge = `第 ${index} ${unit}`
          return {
            key: `${record.bvid}:${record.cid}`,
            index,
            badge,
            title: record.part?.trim() || badge,
            bvid: record.bvid,
            cid: record.cid,
            outputPath: record.outputPath || '',
            fileSize: Math.max(0, record.fileSize || 0),
            completedAt: record.downloadedAt ?? record.updatedAt ?? 0,
            qn: record.qn,
            ogvCategory
          }
        })
        .sort((a, b) => a.index - b.index || a.completedAt - b.completedAt)

      items.push({
        id: `download:${key}`,
        source: 'download',
        kind: ogvCategory === 'cinema' ? 'ogv-cinema' : 'ogv-bangumi',
        title,
        subtitle: uname || (ogvCategory === 'cinema' ? '剧集合集' : '追番合集'),
        uname,
        unameFace,
        cover,
        localCoverPath: '',
        bvid: primary.bvid,
        unit,
        ogvBadge: ogvCategory === 'cinema' ? '剧集' : '番剧',
        totalEpisodes: Math.max(maxPositive(list.map(record => record.pages)) ?? 0, episodes.length),
        totalSize,
        completedAt,
        qn,
        episodes
      })
      continue
    }

    const maxPages = maxPositive(list.map(record => record.pages)) ?? 0
    const isMulti = list.length > 1 || maxPages > 1 || list.some(record => positivePage(record.page) > 1)
    const episodes: FinishedEpisode[] = list
      .map(record => {
        const index = positivePage(record.page)
        const badge = isMulti ? `P${index}` : 'P1'
        return {
          key: `${record.bvid}:${record.cid}`,
          index,
          badge,
          title: isMulti ? record.part?.trim() || record.title || badge : record.title || badge,
          bvid: record.bvid,
          cid: record.cid,
          outputPath: record.outputPath || '',
          fileSize: Math.max(0, record.fileSize || 0),
          completedAt: record.downloadedAt ?? record.updatedAt ?? 0,
          qn: record.qn
        }
      })
      .sort((a, b) => a.index - b.index || a.completedAt - b.completedAt)

    items.push({
      id: `download:${key}`,
      source: 'download',
      kind: isMulti ? 'multi' : 'single',
      title,
      subtitle: uname || firstNonEmpty(list.map(record => record.folderName)) || '下载视频',
      uname,
      unameFace,
      cover,
      localCoverPath: '',
      bvid: primary.bvid,
      unit: 'P',
      ogvBadge: '',
      totalEpisodes: isMulti ? Math.max(maxPages, episodes.length) : 1,
      totalSize,
      completedAt,
      qn,
      episodes
    })
  }

  return items
}

/**
 * 将本地缓存转换记录聚合成「成片 / 本地缓存」列表：
 * - 仅保留已完成（success / skipped）且产物文件存在的记录
 * - 同 groupTitle 条数 >= 2 时聚合为合集卡片，否则渲染单视频卡片
 */
export function buildFinishedCacheItems(tasks: readonly FinishedCacheInput[]): FinishedItem[] {
  const ready = tasks.filter(
    task =>
      (task.status === 'success' || task.status === 'skipped') && Boolean(task.outputPath) && task.fileExists !== false
  )
  const grouped = new Map<string, FinishedCacheInput[]>()
  const standalone: FinishedCacheInput[] = []

  for (const task of ready) {
    const groupTitle = task.groupTitle?.trim() || ''
    if (!groupTitle) {
      standalone.push(task)
      continue
    }
    const list = grouped.get(groupTitle) ?? []
    list.push(task)
    grouped.set(groupTitle, list)
  }

  const items: FinishedItem[] = []
  const toSingle = (task: FinishedCacheInput): FinishedItem => {
    const groupTitle = task.groupTitle?.trim() || ''
    const outputPath = task.outputPath || ''
    const fileSize = Math.max(0, task.fileSize || 0)
    const completedAt = task.completedAt ?? task.updatedAt ?? 0
    return {
      id: `cache:single:${task.bvid}:${outputPath}`,
      source: 'cache',
      kind: 'single',
      title: task.title || task.bvid,
      subtitle: task.uname?.trim() || (groupTitle && groupTitle !== task.title ? groupTitle : '本地缓存'),
      uname: task.uname?.trim() || '',
      unameFace: task.unameFace?.trim() || '',
      cover: task.coverUrl?.trim() || '',
      localCoverPath: task.coverPath?.trim() || '',
      bvid: task.bvid,
      unit: 'P',
      ogvBadge: '',
      totalEpisodes: 1,
      totalSize: fileSize,
      completedAt,
      episodes: [
        {
          key: `${task.bvid}:${outputPath}`,
          index: 1,
          badge: 'P1',
          title: task.title || task.bvid,
          bvid: task.bvid,
          outputPath,
          fileSize,
          completedAt
        }
      ]
    }
  }

  for (const [groupTitle, list] of grouped.entries()) {
    if (list.length < 2) {
      standalone.push(...list)
      continue
    }
    const sorted = [...list].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN', { numeric: true }))
    const allOgv = sorted.every(task => task.type === 'ogv')
    const unit: 'P' | '话' | '集' = allOgv ? '话' : '集'
    const uname = firstNonEmpty(sorted.map(task => task.uname))
    const unameFace = firstNonEmpty(sorted.map(task => task.unameFace))
    const cover = firstNonEmpty(sorted.map(task => task.coverUrl))
    const localCoverPath = firstNonEmpty(sorted.map(task => task.coverPath))
    const totalSize = sorted.reduce((sum, task) => sum + Math.max(0, task.fileSize || 0), 0)
    const completedAt = sorted.reduce((max, task) => Math.max(max, task.completedAt ?? task.updatedAt ?? 0), 0)

    const episodes: FinishedEpisode[] = sorted.map((task, idx) => {
      const index = idx + 1
      return {
        key: `${task.bvid}:${task.outputPath || ''}`,
        index,
        badge: allOgv ? `第 ${index} 话` : `第 ${index} 集`,
        title: task.title || task.bvid,
        bvid: task.bvid,
        outputPath: task.outputPath || '',
        fileSize: Math.max(0, task.fileSize || 0),
        completedAt: task.completedAt ?? task.updatedAt ?? 0
      }
    })

    items.push({
      id: `cache:group:${groupTitle}`,
      source: 'cache',
      kind: allOgv ? 'ogv-bangumi' : 'multi',
      title: groupTitle,
      subtitle: uname || '缓存合集',
      uname,
      unameFace,
      cover,
      localCoverPath,
      bvid: sorted[0].bvid,
      unit,
      ogvBadge: allOgv ? '番剧' : '',
      totalEpisodes: episodes.length,
      totalSize,
      completedAt,
      episodes
    })
  }

  for (const task of standalone) {
    items.push(toSingle(task))
  }

  return items
}

/** 封面右上角集数角标 */
export function formatFinishedCountBadge(
  item: Pick<FinishedItem, 'kind' | 'episodes' | 'totalEpisodes' | 'unit'>
): string {
  const stored = item.episodes.length
  if (item.kind === 'single') return ''
  if (item.kind === 'ogv-bangumi') return `已存 ${stored} 话`
  if (item.kind === 'ogv-cinema') return `已存 ${stored} 集`
  if (item.totalEpisodes > stored) return `已存 ${stored}/${item.totalEpisodes}${item.unit}`
  return `全 ${stored}${item.unit}`
}

/** 按类型、搜索词、排序维度与升降序筛选成片列表 */
export function filterAndSortFinishedItems(
  items: readonly FinishedItem[],
  options: {
    typeFilter: FinishedTypeFilter
    search: string
    sortBy: FinishedSortBy
    sortDir: FinishedSortDir
  }
): FinishedItem[] {
  const query = options.search.trim().toLowerCase()
  const filtered = items.filter(item => {
    if (options.typeFilter === 'single' && item.kind !== 'single') return false
    if (options.typeFilter === 'multi' && item.kind !== 'multi') return false
    if (options.typeFilter === 'ogv' && item.kind !== 'ogv-bangumi' && item.kind !== 'ogv-cinema') return false
    if (!query) return true
    const haystack = [
      item.title,
      item.subtitle,
      item.uname,
      item.bvid,
      ...item.episodes.map(episode => `${episode.title} ${episode.bvid}`)
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })

  const dir = options.sortDir === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => {
    const diff =
      options.sortBy === 'title'
        ? a.title.localeCompare(b.title, 'zh-CN', { numeric: true })
        : options.sortBy === 'size'
          ? a.totalSize - b.totalSize
          : a.completedAt - b.completedAt
    if (diff !== 0) return diff * dir
    return a.title.localeCompare(b.title, 'zh-CN', { numeric: true })
  })
}
