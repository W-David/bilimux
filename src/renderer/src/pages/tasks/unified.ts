import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore, type DownloadTaskRow } from '@renderer/store/download'
import type { ConvertTask } from '@renderer/types/convert'
import { computed } from 'vue'

export type UnifiedTask =
  | { kind: 'download'; id: string; sort: number; row: DownloadTaskRow }
  | { kind: 'convert'; id: string; sort: number; task: ConvertTask }

export type TaskFilter = 'all' | 'active' | 'completed' | 'failed'

const CONVERT_ACTIVE = new Set(['waiting', 'preprocess', 'importing', 'writing'])
const CONVERT_COMPLETED = new Set(['success', 'skipped'])
const CONVERT_FAILED = new Set(['fail', 'interrupted', 'missing'])

export function isConvertActive(task: ConvertTask): boolean {
  if (task.status === 'scanned') return false
  return CONVERT_ACTIVE.has(task.status)
}

export function isConvertCompleted(task: ConvertTask): boolean {
  return CONVERT_COMPLETED.has(task.status)
}

export function isConvertFailed(task: ConvertTask): boolean {
  return CONVERT_FAILED.has(task.status)
}

export function useUnifiedTasks() {
  const downloadStore = useDownloadStore()
  const convertStore = useConvertStore()

  const downloadRows = computed<UnifiedTask[]>(() => {
    const rows = [...downloadStore.activeList, ...downloadStore.completedList]
    return rows.map(row => ({
      kind: 'download' as const,
      id: `dl:${row.video.bvid}:${row.page.cid}`,
      sort: row.history?.updatedAt || 0,
      row
    }))
  })

  const convertRows = computed<UnifiedTask[]>(() => {
    return convertStore.entireList
      .filter(task => {
        if (task.status === 'scanned' || task.status === 'missing') return false
        if (
          (task.status === 'success' || task.status === 'skipped') &&
          (!task.outputPath || task.fileExists === false)
        ) {
          return false
        }
        return true
      })
      .map(task => ({
        kind: 'convert' as const,
        id: `cv:${task.id}`,
        sort: task.updatedAt || task.startedAt || 0,
        task
      }))
  })

  const sortedAll = computed(() =>
    [...downloadRows.value, ...convertRows.value].sort((a, b) => b.sort - a.sort || a.id.localeCompare(b.id))
  )

  const active = computed(() =>
    sortedAll.value.filter(item => {
      if (item.kind === 'download') return downloadStore.partLane(item.row.video.bvid, item.row.page.cid) === 'active'
      return isConvertActive(item.task)
    })
  )

  const failed = computed(() =>
    sortedAll.value.filter(item => {
      if (item.kind === 'download') {
        const { bvid } = item.row.video
        const { cid } = item.row.page
        if (downloadStore.partLane(bvid, cid) === 'active') return false
        return downloadStore.isDownloadFailed(bvid, cid)
      }
      return isConvertFailed(item.task)
    })
  )

  const completed = computed(() =>
    sortedAll.value.filter(item => {
      if (item.kind === 'download') {
        const { bvid } = item.row.video
        const { cid } = item.row.page
        if (downloadStore.partLane(bvid, cid) === 'active') return false
        return downloadStore.isDownloadCompleted(bvid, cid)
      }
      return isConvertCompleted(item.task)
    })
  )

  /** 全部按「进行中 → 失败 → 已完成」展示，便于优先处理活跃和异常任务 */
  const all = computed(() => [...active.value, ...failed.value, ...completed.value])

  return { all, active, completed, failed }
}
