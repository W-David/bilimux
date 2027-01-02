import { emitter, ipc } from '@renderer/ipc'
import { fetchVideoPages } from '@renderer/services/video'
import { downloadTaskId, isDownloadRecordMissing, type DownloadQn, type DownloadQualitiesQuery } from '@shared/download'
import type {
  BiliVideoPage,
  DownloadHistoryRecord,
  DownloadProgressStatus,
  DownloadTaskKey,
  FavoriteResource
} from '@shared/types'
import { toErrorMessage } from '@shared/error'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import logger from 'electron-log/renderer'
import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'

type DownloadItemStatus = DownloadProgressStatus | 'idle'

type DownloadItemState = {
  status: DownloadItemStatus
  progress: number
  message: string
  outputPath: string
  /** 已接收字节（DASH 为音视频合计） */
  received: number
  /** 总字节；未知时为 0 */
  total: number
  /** 实时下载速度（bytes/s） */
  speed: number
}

type DownloadPartLane = 'waiting' | 'active' | 'completed'

export type DownloadTaskRow = {
  video: FavoriteResource
  folderName: string
  page: BiliVideoPage
  pagesTotal: number
  history: DownloadHistoryRecord | null
  kind?: 'ugc' | 'ogv'
  epId?: number
  ogvCategory?: 'bangumi' | 'cinema'
}

type VideoBadge = {
  status: 'idle' | 'active' | 'partial' | 'completed'
  label: string
}

const ACTIVE_STATUS = new Set<DownloadItemStatus>([
  'waiting',
  'downloading',
  'paused',
  'preprocess',
  'importing',
  'writing'
])

const COMPLETED_HISTORY_STATUS = new Set(['completed', 'failed', 'interrupted', 'cancelled'])
const FAILED_HISTORY_STATUS = new Set(['failed', 'interrupted', 'cancelled'])

const speedSamples = new Map<string, { time: number; received: number }>()
const PAGES_CACHE_TTL_MS = 5 * 60_000

let ipcListenersRegistered = false
let historyLoadVersion = 0

function emptyItem(): DownloadItemState {
  return {
    status: 'idle',
    progress: 0,
    message: '',
    outputPath: '',
    received: 0,
    total: 0,
    speed: 0
  }
}

function parseTaskKey(key: string): { bvid: string; cid: number } | null {
  const index = key.lastIndexOf(':')
  if (index <= 0) return null
  const bvid = key.slice(0, index)
  const cid = Number(key.slice(index + 1))
  if (!bvid || !Number.isFinite(cid)) return null
  return { bvid, cid }
}

function applyHistoryToState(state: DownloadItemState, record: DownloadHistoryRecord): void {
  if (ACTIVE_STATUS.has(state.status)) return
  if (isDownloadRecordMissing(record)) {
    Object.assign(state, emptyItem())
    return
  }
  const { status: historyStatus, fileExists, outputPath: path } = record
  if (historyStatus === 'completed' && Boolean(path && fileExists)) {
    state.status = 'success'
    state.progress = 100
    state.message = ''
    state.outputPath = path || ''
    state.received = record.fileSize || 0
    state.total = record.fileSize || 0
    state.speed = 0
    return
  }
  if (state.status !== 'idle') return
  if (historyStatus === 'failed') {
    state.status = 'fail'
    state.message = record.errorMessage || '上次下载失败'
    return
  }
  if (historyStatus === 'cancelled') {
    state.status = 'fail'
    state.message = record.errorMessage || '已取消'
    return
  }
  if (historyStatus === 'paused') {
    state.status = 'paused'
    return
  }
  if (historyStatus === 'downloading') {
    state.status = 'fail'
    state.message = record.errorMessage || '上次下载未完成'
    return
  }
  state.status = 'fail'
  state.message = record.errorMessage || '上次下载未完成'
}

function syntheticVideo(record: DownloadHistoryRecord, favorite?: FavoriteResource): FavoriteResource {
  if (favorite) {
    return {
      ...favorite,
      cover: favorite.cover || record.cover || '',
      upper: {
        ...favorite.upper,
        name: favorite.upper.name || record.uname || '',
        face: favorite.upper.face || record.unameFace || ''
      }
    }
  }
  return {
    id: 0,
    type: 2,
    title: record.title,
    cover: record.cover || '',
    duration: 0,
    attr: 0,
    bvid: record.bvid,
    page: record.page,
    upper: {
      mid: 0,
      name: record.uname || '',
      face: record.unameFace || ''
    }
  }
}

/**
 * 下载状态全局 store：IPC 下载事件只注册一份监听，
 * 所有 DownloadStatus 通过 bvid+cid 读取共享状态
 */
export const useDownloadStore = defineStore('download', () => {
  const items = reactive<Record<string, DownloadItemState>>({})
  const cidsByBvid = reactive<Record<string, number[]>>({})
  const pagesByBvid = reactive<Record<string, BiliVideoPage[]>>({})
  const pagesLoading = reactive<Record<string, boolean>>({})
  const pagesFetchedAt = new Map<string, number>()
  const pagesInflight = new Map<string, Promise<BiliVideoPage[]>>()
  const snapshots = reactive<Record<string, Omit<DownloadTaskRow, 'history'>>>({})
  const history = ref<DownloadHistoryRecord[]>([])

  const historyMap = computed(() => {
    const map = new Map<string, DownloadHistoryRecord[]>()
    for (const record of history.value) {
      const list = map.get(record.bvid) ?? []
      list.push(record)
      map.set(record.bvid, list)
    }
    return map
  })

  function trackCid(bvid: string, cid: number): void {
    const current = cidsByBvid[bvid]
    if (current?.includes(cid)) return
    cidsByBvid[bvid] = current ? [...current, cid] : [cid]
  }

  function getItem(bvid: string, cid: number): DownloadItemState {
    const key = downloadTaskId(bvid, cid)
    trackCid(bvid, cid)
    let item = items[key]
    if (!item) {
      item = emptyItem()
      items[key] = item
    }
    return item
  }

  function peekItem(bvid: string, cid: number): DownloadItemState | undefined {
    return items[downloadTaskId(bvid, cid)]
  }

  function historyFor(bvid: string, cid: number): DownloadHistoryRecord | undefined {
    const list = historyMap.value.get(bvid) ?? []
    const exact = list.find(record => record.cid === cid)
    if (exact) return exact
    const loaded = pagesByBvid[bvid]
    const isFirst = loaded?.[0]?.cid === cid
    if (cid !== 0 && (isFirst || !loaded)) {
      return list.find(record => record.cid === 0)
    }
    return undefined
  }

  function lookupFavorite(bvid: string): { video: FavoriteResource; folderName: string } | undefined {
    for (const snap of Object.values(snapshots)) {
      if (snap.video.bvid === bvid) return { video: snap.video, folderName: snap.folderName }
    }
    return undefined
  }

  function rememberTask(
    video: FavoriteResource,
    folderName: string,
    page: BiliVideoPage,
    pagesTotal: number,
    extra?: { kind?: 'ugc' | 'ogv'; epId?: number; ogvCategory?: 'bangumi' | 'cinema' }
  ): void {
    snapshots[downloadTaskId(video.bvid, page.cid)] = {
      video: {
        ...video,
        upper: { ...video.upper },
        cnt_info: video.cnt_info ? { ...video.cnt_info } : undefined
      },
      folderName,
      page,
      pagesTotal,
      kind: extra?.kind ?? 'ugc',
      epId: extra?.epId,
      ogvCategory: extra?.ogvCategory
    }
  }

  function rowFromHistory(record: DownloadHistoryRecord): DownloadTaskRow {
    const favorite = lookupFavorite(record.bvid)
    return {
      video: syntheticVideo(record, favorite?.video),
      folderName: favorite?.folderName || record.folderName,
      page: {
        cid: record.cid,
        page: record.page,
        part: record.part,
        duration: favorite?.video.duration ?? 0
      },
      pagesTotal:
        Number(favorite?.video.page) > 1 ? Number(favorite?.video.page) : Math.max(record.pages ?? 0, record.page, 1),
      history: record,
      kind: record.kind,
      epId: record.epId,
      ogvCategory: record.ogvCategory
    }
  }

  function rowFor(bvid: string, cid: number, record?: DownloadHistoryRecord | null): DownloadTaskRow | null {
    const key = downloadTaskId(bvid, cid)
    const snap = snapshots[key]
    const historyRecord = record === undefined ? (historyFor(bvid, cid) ?? null) : record
    if (snap) {
      return {
        ...snap,
        video: {
          ...snap.video,
          cover: snap.video.cover || historyRecord?.cover || ''
        },
        history: historyRecord
      }
    }
    if (historyRecord) return rowFromHistory(historyRecord)
    const favorite = lookupFavorite(bvid)
    if (!favorite) return null
    const loaded = pagesByBvid[bvid]
    const page = loaded?.find(item => item.cid === cid)
    if (!page) return null
    return {
      video: favorite.video,
      folderName: favorite.folderName,
      page,
      pagesTotal: loaded?.length || Number(favorite.video.page) || 1,
      history: null
    }
  }

  function partLane(bvid: string, cid: number): DownloadPartLane {
    const item = peekItem(bvid, cid)
    const record = historyFor(bvid, cid)
    if (item && ACTIVE_STATUS.has(item.status)) return 'active'
    if (record && isDownloadRecordMissing(record)) return 'waiting'
    if (item && (item.status === 'success' || item.status === 'fail')) return 'completed'
    if (record?.status === 'paused' || record?.status === 'downloading') return 'active'
    if (record && COMPLETED_HISTORY_STATUS.has(record.status)) return 'completed'
    return 'waiting'
  }

  function isCidDownloaded(bvid: string, cid: number): boolean {
    const item = peekItem(bvid, cid)
    const record = historyFor(bvid, cid)
    if (item && ACTIVE_STATUS.has(item.status)) return false
    if (record && isDownloadRecordMissing(record)) return false
    if (item?.status === 'success' && Boolean(item.outputPath)) return true
    if (record?.status === 'completed' && Boolean(record.outputPath) && record.fileExists !== false) return true
    return false
  }

  const activeList = computed<DownloadTaskRow[]>(() => {
    const rows: DownloadTaskRow[] = []
    for (const key of Object.keys(items)) {
      const parsed = parseTaskKey(key)
      if (!parsed) continue
      if (partLane(parsed.bvid, parsed.cid) !== 'active') continue
      const row = rowFor(parsed.bvid, parsed.cid)
      if (row) rows.push(row)
    }
    return rows
  })

  const completedList = computed<DownloadTaskRow[]>(() => {
    const seen = new Set<string>()
    const rows: DownloadTaskRow[] = []
    const push = (bvid: string, cid: number, record?: DownloadHistoryRecord | null): void => {
      const key = downloadTaskId(bvid, cid)
      if (seen.has(key)) return
      if (partLane(bvid, cid) !== 'completed') return
      const row = rowFor(bvid, cid, record)
      if (!row) return
      seen.add(key)
      rows.push(row)
    }

    for (const key of Object.keys(items)) {
      const parsed = parseTaskKey(key)
      if (!parsed) continue
      push(parsed.bvid, parsed.cid)
    }
    for (const record of history.value) {
      push(record.bvid, record.cid, record)
    }
    return rows
  })

  function isDownloadFailed(bvid: string, cid: number): boolean {
    const item = peekItem(bvid, cid)
    if (item) {
      if (item.status === 'fail') return true
      if (item.status === 'success' || ACTIVE_STATUS.has(item.status)) return false
    }
    const record = historyFor(bvid, cid)
    return Boolean(record && FAILED_HISTORY_STATUS.has(record.status))
  }

  function isDownloadCompleted(bvid: string, cid: number): boolean {
    const item = peekItem(bvid, cid)
    if (item) {
      if (item.status === 'success') return true
      if (item.status === 'fail' || ACTIVE_STATUS.has(item.status)) return false
    }
    const record = historyFor(bvid, cid)
    return Boolean(record && record.status === 'completed' && !isDownloadRecordMissing(record))
  }

  function videoBadge(bvid: string, expectedPages = 0): VideoBadge {
    const loaded = pagesByBvid[bvid]
    const cids = new Set<number>(cidsByBvid[bvid] ?? [])
    if (loaded?.length) {
      for (const page of loaded) cids.add(page.cid)
    }
    for (const record of historyMap.value.get(bvid) ?? []) cids.add(record.cid)

    let active = 0
    let completed = 0
    for (const cid of cids) {
      if (partLane(bvid, cid) === 'active') active += 1
      if (isCidDownloaded(bvid, cid)) completed += 1
    }

    const total = loaded?.length || (expectedPages > 0 ? expectedPages : cids.size)
    if (active > 0) return { status: 'active', label: '下载中' }
    if (total > 0 && completed >= total && completed > 0) return { status: 'completed', label: '已下载' }
    if (completed > 0) return { status: 'partial', label: `已下载 ${completed}/${total || '?'}` }
    return { status: 'idle', label: '' }
  }

  function isCidActive(bvid: string, cid: number): boolean {
    return partLane(bvid, cid) === 'active'
  }

  function isCidCompleted(bvid: string, cid: number): boolean {
    return partLane(bvid, cid) === 'completed'
  }

  function enqueuePart(
    video: FavoriteResource,
    folderName: string,
    page: BiliVideoPage,
    pagesTotal: number,
    extra?: { kind?: 'ugc' | 'ogv'; epId?: number; qn?: number; ogvCategory?: 'bangumi' | 'cinema' }
  ): boolean {
    const item = getItem(video.bvid, page.cid)
    if (ACTIVE_STATUS.has(item.status) || item.status === 'success') return false
    const previous = item.status
    const previousSnap = snapshots[downloadTaskId(video.bvid, page.cid)]
    const kind = extra?.kind ?? previousSnap?.kind ?? 'ugc'
    const epId = extra?.epId ?? previousSnap?.epId
    const ogvCategory = extra?.ogvCategory ?? previousSnap?.ogvCategory
    rememberTask(video, folderName, page, pagesTotal, { kind, epId, ogvCategory })
    emitter.invoke('download:video', {
      bvid: video.bvid,
      cid: page.cid,
      page: page.page,
      pages: pagesTotal,
      part: page.part,
      title: kind === 'ogv' ? folderName || video.title : video.title,
      uname: video.upper.name,
      unameFace: video.upper.face,
      folderName,
      coverUrl: video.cover,
      kind,
      epId,
      ogvCategory,
      qn: extra?.qn
    })
    item.status = 'waiting'
    if (previous !== 'fail') {
      item.progress = 0
    }
    return true
  }

  if (!ipcListenersRegistered) {
    ipcListenersRegistered = true

    ipc.on('download:item:start', (_, { bvid, cid }) => {
      const item = getItem(bvid, cid)
      const key = downloadTaskId(bvid, cid)
      const previous = item.status
      item.status = 'downloading'
      if (previous !== 'paused' && previous !== 'fail') {
        item.progress = 0
        item.received = 0
        item.total = 0
      }
      if (previous === 'fail') {
        item.received = 0
        item.total = 0
      }
      item.speed = 0
      item.message = ''
      if (previous !== 'paused') speedSamples.delete(key)
    })

    ipc.on('download:item:progress', (_, { bvid, cid, type, progress, received, total }) => {
      const key = downloadTaskId(bvid, cid)
      const item = getItem(bvid, cid)
      item.status = type
      item.progress = progress
      if (typeof received === 'number') item.received = Math.max(0, received)
      if (typeof total === 'number') item.total = Math.max(0, total)
      if (type === 'downloading') {
        if (typeof received === 'number') {
          const now = Date.now()
          const prev = speedSamples.get(key)
          if (!prev || received < prev.received) {
            speedSamples.set(key, { time: now, received })
          } else if (now - prev.time >= 250) {
            const instant = ((received - prev.received) * 1000) / (now - prev.time)
            item.speed = item.speed > 0 ? item.speed * 0.55 + instant * 0.45 : instant
            speedSamples.set(key, { time: now, received })
          }
        }
      } else {
        item.speed = 0
        speedSamples.delete(key)
      }
    })

    ipc.on('download:item:end', (_, { bvid, cid, success, message, outputPath, cancelled }) => {
      if (cancelled) {
        const itemKey = downloadTaskId(bvid, cid)
        if (items[itemKey]) Object.assign(items[itemKey], emptyItem())
        delete snapshots[itemKey]
        speedSamples.delete(itemKey)
        history.value = history.value.filter(record => !(record.bvid === bvid && record.cid === cid))
        return
      }
      const item = getItem(bvid, cid)
      const key = downloadTaskId(bvid, cid)
      item.status = success ? 'success' : 'fail'
      item.speed = 0
      if (success) {
        item.progress = 100
        if (item.total > 0) item.received = item.total
      }
      item.message = message
      item.outputPath = outputPath || ''
      speedSamples.delete(key)
      void refreshHistoryRecord({ bvid, cid })
    })
  }

  async function refreshHistoryRecord(key: { bvid: string; cid: number }): Promise<void> {
    try {
      const record = await emitter.invoke('download:history:get', key)
      const next = history.value.filter(item => !(item.bvid === key.bvid && item.cid === key.cid))
      if (record) next.unshift(record)
      history.value = next
    } catch (error) {
      logger.warn('刷新下载历史失败:', error)
    }
  }

  async function loadQualities(query: DownloadQualitiesQuery): Promise<DownloadQn[]> {
    return emitter.invoke('download:qualities', query)
  }

  async function loadPages(bvid: string): Promise<BiliVideoPage[]> {
    const cached = pagesByBvid[bvid]
    const fetchedAt = pagesFetchedAt.get(bvid) ?? 0
    if (cached?.length && Date.now() - fetchedAt < PAGES_CACHE_TTL_MS) return cached
    const pending = pagesInflight.get(bvid)
    if (pending) return pending

    pagesLoading[bvid] = true
    const task = (async () => {
      try {
        const pages = await fetchVideoPages(bvid)
        pagesByBvid[bvid] = pages
        pagesFetchedAt.set(bvid, Date.now())
        for (const page of pages) trackCid(bvid, page.cid)
        return pages
      } finally {
        pagesLoading[bvid] = false
      }
    })()
    pagesInflight.set(bvid, task)
    try {
      return await task
    } finally {
      if (pagesInflight.get(bvid) === task) pagesInflight.delete(bvid)
    }
  }

  const loadHistory = async (): Promise<void> => {
    const version = ++historyLoadVersion
    try {
      const records = await emitter.invoke('download:history:list')
      if (version !== historyLoadVersion) return
      history.value = records
      const recordKeys = new Set(records.map(r => downloadTaskId(r.bvid, r.cid)))
      for (const record of records) {
        trackCid(record.bvid, record.cid)
        applyHistoryToState(getItem(record.bvid, record.cid), record)
      }
      for (const key of Object.keys(items)) {
        if (items[key].status === 'success' && !recordKeys.has(key)) {
          Object.assign(items[key], emptyItem())
        }
      }
    } catch (error) {
      logger.warn('查询下载历史失败:', error)
    }
  }

  /** 清空下载历史：删除数据库记录并重置内存中的下载状态 */
  const clearHistory = async (): Promise<void> => {
    historyLoadVersion += 1
    await emitter.invoke('download:history:clear')
    history.value = []
    for (const key of Object.keys(items)) {
      Object.assign(items[key], emptyItem())
    }
    for (const key of Object.keys(snapshots)) delete snapshots[key]
  }

  const removeItem = async (row: DownloadTaskRow, deleteFile = false): Promise<void> => {
    const key = { bvid: row.video.bvid, cid: row.page.cid }
    try {
      await emitter.invoke('download:history:remove', key, deleteFile)
      history.value = history.value.filter(record => !(record.bvid === key.bvid && record.cid === key.cid))
      const itemKey = downloadTaskId(key.bvid, key.cid)
      if (items[itemKey]) Object.assign(items[itemKey], emptyItem())
      delete snapshots[itemKey]
      toastSuccess(deleteFile ? '已删除下载记录和文件' : '已删除下载记录')
    } catch (error) {
      const message = toErrorMessage(error)
      toastError(`删除失败: ${message}`)
    }
  }

  /** 批量删除下载历史记录（支持合集一键删除），默认仅删记录 */
  const removeRecords = async (keys: DownloadTaskKey[], deleteFile = false): Promise<void> => {
    if (keys.length === 0) return
    try {
      const results = await Promise.allSettled(
        keys.map(key => emitter.invoke('download:history:remove', key, deleteFile))
      )
      const succeeded = keys.filter((_, index) => results[index].status === 'fulfilled')
      if (succeeded.length > 0) {
        const keySet = new Set(succeeded.map(key => downloadTaskId(key.bvid, key.cid)))
        history.value = history.value.filter(record => !keySet.has(downloadTaskId(record.bvid, record.cid)))
        for (const itemKey of keySet) {
          if (items[itemKey]) Object.assign(items[itemKey], emptyItem())
          delete snapshots[itemKey]
          speedSamples.delete(itemKey)
        }
      }
      const rejected = results.find(result => result.status === 'rejected')
      if (rejected && rejected.status === 'rejected') {
        throw rejected.reason
      }
      toastSuccess(deleteFile ? '已删除下载记录和文件' : '已删除下载记录')
    } catch (error) {
      const message = toErrorMessage(error)
      toastError(`删除失败: ${message}`)
    }
  }

  const totalSpeed = computed(() =>
    Object.values(items).reduce((sum, item) => sum + (item.status === 'downloading' ? item.speed : 0), 0)
  )

  const canPauseAllDownloads = computed(() =>
    Object.values(items).some(item => item.status === 'waiting' || item.status === 'downloading')
  )

  const canResumeAllDownloads = computed(() => Object.values(items).some(item => item.status === 'paused'))

  /** 全部暂停：仅作用于下载任务（等待中/下载中） */
  const pauseAllDownloads = (): void => {
    for (const key of Object.keys(items)) {
      const parsed = parseTaskKey(key)
      if (!parsed) continue
      const item = items[key]
      if (item.status !== 'waiting' && item.status !== 'downloading') continue
      emitter.invoke('download:pause', { bvid: parsed.bvid, cid: parsed.cid })
    }
  }

  /** 全部继续：仅作用于已暂停的下载任务 */
  const resumeAllDownloads = (): void => {
    for (const key of Object.keys(items)) {
      const parsed = parseTaskKey(key)
      if (!parsed) continue
      const item = items[key]
      if (item.status !== 'paused') continue
      emitter.invoke('download:resume', { bvid: parsed.bvid, cid: parsed.cid })
      item.status = 'waiting'
      item.speed = 0
      speedSamples.delete(key)
    }
  }

  /** 清空下载历史：只清理非活跃任务历史与内存记录，不动进行中的下载和本地文件 */
  const clearFinishedHistory = async (): Promise<void> => {
    const activeKeys = new Set(
      Object.entries(items)
        .filter(([, item]) => ACTIVE_STATUS.has(item.status))
        .map(([key]) => key)
    )
    const keys = new Map<string, { bvid: string; cid: number }>()
    for (const [key, item] of Object.entries(items)) {
      if (activeKeys.has(key)) continue
      if (item.status === 'success' || item.status === 'fail') {
        const parsed = parseTaskKey(key)
        if (parsed) keys.set(key, parsed)
      }
    }
    for (const record of history.value) {
      const key = downloadTaskId(record.bvid, record.cid)
      if (activeKeys.has(key)) continue
      keys.set(key, { bvid: record.bvid, cid: record.cid })
    }
    if (keys.size === 0) return
    const results = await Promise.allSettled(
      [...keys.values()].map(key => emitter.invoke('download:history:remove', key, false))
    )
    const rejected = results.find(result => result.status === 'rejected')
    if (rejected && rejected.status === 'rejected') throw rejected.reason
    const keySet = new Set(keys.keys())
    history.value = history.value.filter(record => !keySet.has(downloadTaskId(record.bvid, record.cid)))
    for (const key of keys.keys()) {
      if (items[key] && !activeKeys.has(key)) Object.assign(items[key], emptyItem())
      delete snapshots[key]
      speedSamples.delete(key)
    }
  }

  return {
    getItem,
    isDownloadFailed,
    isDownloadCompleted,
    totalSpeed,
    canPauseAllDownloads,
    canResumeAllDownloads,
    pauseAllDownloads,
    resumeAllDownloads,
    clearFinishedHistory,
    loadPages,
    loadQualities,
    pagesByBvid,
    pagesLoading,
    loadHistory,
    clearHistory,
    removeItem,
    removeRecords,
    history,
    partLane,
    videoBadge,
    isCidActive,
    isCidCompleted,
    isCidDownloaded,
    rememberTask,
    enqueuePart,
    activeList,
    completedList
  }
})
