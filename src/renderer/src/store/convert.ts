import type { ConvertTask } from '@renderer/types/convert'
import { emitter, ipc } from '@renderer/ipc'
import { showToast, toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import { countPendingConvertTasks } from '@shared/finished'
import type { ConvertHistoryRecord, ConvertPrescanResult } from '@shared/types'
import logger from 'electron-log/renderer'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

type ConvertRunStatus = 'idle' | 'scanning' | 'processing' | 'success' | 'error'

const HISTORY_STATUS_MAP: Record<ConvertHistoryRecord['status'], ConvertTask['status']> = {
  completed: 'success',
  failed: 'fail',
  skipped: 'skipped',
  interrupted: 'interrupted',
  missing: 'missing',
  processing: 'waiting',
  scanned: 'scanned'
}

const ACTIVE_CONVERT_STATUS = new Set(['waiting', 'preprocess', 'importing', 'writing'])

let listenersRegistered = false
// 历史加载版本号：清空历史时递增，阻止清空前的异步加载结果把旧数据写回内存
let historyVersion = 0

/**
 * 转换任务全局 store：实时任务 + 转换历史合并，并提供分组视图数据
 */
export const useConvertStore = defineStore('convert', () => {
  const tasks = ref<Map<string, ConvertTask>>(new Map())
  const history = ref<ConvertHistoryRecord[]>([])
  const runStatus = ref<ConvertRunStatus>('idle')
  const errorMessage = ref('')
  const successCount = ref(0)
  const failCount = ref(0)
  const hasScanned = ref(false)

  const liveBvids = computed(() => new Set(tasks.value.keys()))

  /** 历史记录转成视图任务 */
  const toTask = (record: ConvertHistoryRecord): ConvertTask => {
    const fileName = record.outputPath ? record.outputPath.split(/[\\/]/).pop() || record.title : record.title
    return {
      id: `history:${record.id}`,
      bvid: record.bvid,
      title: record.title || fileName,
      fileName,
      filePath: record.outputPath || '',
      status: HISTORY_STATUS_MAP[record.status],
      progress: record.status === 'completed' || record.status === 'skipped' ? 100 : 0,
      finished: record.status !== 'processing',
      message: record.errorMessage || (record.status === 'skipped' ? '产物已存在，跳过合成' : ''),
      durationMs: record.durationMs,
      fileSize: record.fileSize,
      fileExists: record.fileExists,
      sourceExists: record.sourceExists,
      type: record.type,
      uname: record.uname,
      unameFace: record.unameFace || '',
      groupTitle: record.groupTitle,
      sourceDir: record.sourceDir,
      coverUrl: record.coverUrl || '',
      coverPath: record.coverPath || '',
      outputPath: record.outputPath || undefined,
      runId: record.runId,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
      updatedAt: record.updatedAt
    }
  }

  /** 全部：实时任务 + 历史（同 bvid 时实时优先） */
  const entireList = computed<ConvertTask[]>(() => {
    const live = Array.from(tasks.value.values()).map(task => ({ ...task, id: `live:${task.id}` }))
    const historyTasks = history.value.filter(record => !liveBvids.value.has(record.bvid)).map(toTask)
    return [...live, ...historyTasks]
  })

  /** 源文件仍在磁盘、等待同步转换的缓存条目数 */
  const pendingCount = computed(() => countPendingConvertTasks(entireList.value))

  const prescan = async (): Promise<ConvertPrescanResult | null> => {
    if (runStatus.value === 'scanning' || runStatus.value === 'processing') return null
    runStatus.value = 'scanning'
    try {
      const result = await emitter.invoke('convert:prescan')
      historyVersion += 1
      tasks.value = new Map()
      await loadHistory()
      hasScanned.value = true
      if (!result.cacheOk) {
        runStatus.value = 'error'
        errorMessage.value = result.message || '缓存扫描失败'
        toastError(result.message || '缓存扫描失败')
        return result
      }
      runStatus.value = 'idle'
      toastSuccess(result.pending > 0 ? `缓存扫描完成，待转换 ${result.pending} 条` : '客户端缓存已是最新')
      return result
    } catch (error) {
      const message = toErrorMessage(error)
      runStatus.value = 'error'
      errorMessage.value = message
      toastError(message)
      return null
    }
  }

  /** 开始一次转换；传入 bvid 时仅转换该条 */
  const start = async (bvid?: string): Promise<void> => {
    if (runStatus.value === 'scanning' || runStatus.value === 'processing') return
    tasks.value = new Map()
    successCount.value = 0
    failCount.value = 0
    errorMessage.value = ''
    runStatus.value = 'scanning'
    try {
      await emitter.invoke('convert:run', bvid)
    } catch (error) {
      const message = toErrorMessage(error)
      runStatus.value = 'error'
      errorMessage.value = message
      toastError(message)
    }
  }

  /** 扫描缓存；有待转条目时接着全部转换 */
  const scanAndConvert = async (): Promise<void> => {
    const result = await prescan()
    if (!result?.cacheOk || result.pending <= 0) return
    await start()
  }

  /** 从主进程加载转换历史 */
  const loadHistory = async (): Promise<void> => {
    const version = historyVersion
    try {
      const records = await emitter.invoke('convert:history:list')
      if (version !== historyVersion) return
      history.value = records
      // 用历史对账信息（文件存在性、源存在性、状态等）补全非活跃的 live 任务
      const recordMap = new Map(records.map(record => [record.bvid, record]))
      let mutated = false
      for (const [bvid, task] of Array.from(tasks.value.entries())) {
        if (ACTIVE_CONVERT_STATUS.has(task.status)) continue
        const record = recordMap.get(bvid)
        if (!record) {
          tasks.value.delete(bvid)
          mutated = true
          continue
        }
        task.outputPath = record.outputPath || task.outputPath || ''
        task.fileExists = record.fileExists
        task.sourceExists = record.sourceExists
        task.runId = record.runId
        task.startedAt = record.startedAt
        task.completedAt = record.completedAt
        task.updatedAt = record.updatedAt
        task.fileSize = record.fileSize
        task.durationMs = record.durationMs
        task.coverUrl = record.coverUrl || task.coverUrl || ''
        task.coverPath = record.coverPath || ''
        task.status = HISTORY_STATUS_MAP[record.status]
        mutated = true
      }
      if (mutated) {
        tasks.value = new Map(tasks.value)
      }
    } catch (error) {
      logger.warn('加载转换历史失败:', error)
    }
  }

  /** 清空转换历史 */
  const clearHistory = async (): Promise<void> => {
    // 先清空本地状态，保证 UI 立即生效；再删除数据库
    historyVersion += 1
    history.value = []
    tasks.value = new Map()
    try {
      await emitter.invoke('convert:history:clear')
    } catch (error) {
      logger.error('清空转换历史失败:', error)
      throw error
    }
  }

  /** 清空转换历史：只清理已结束的任务记录，不影响进行中的转换，不删除本地文件 */
  const clearFinishedHistory = async (): Promise<void> => {
    const finished = entireList.value.filter(
      task => !ACTIVE_CONVERT_STATUS.has(task.status) && task.status !== 'scanned'
    )
    if (finished.length === 0) return
    const results = await Promise.allSettled(
      finished.map(task => emitter.invoke('convert:history:remove', task.bvid, false))
    )
    const rejected = results.find(result => result.status === 'rejected')
    if (rejected && rejected.status === 'rejected') throw rejected.reason
    const bvids = new Set(finished.map(task => task.bvid))
    history.value = history.value.filter(record => !bvids.has(record.bvid))
    const next = new Map(tasks.value)
    for (const task of finished) {
      const current = next.get(task.bvid)
      if (current && !ACTIVE_CONVERT_STATUS.has(current.status)) next.delete(task.bvid)
    }
    tasks.value = next
  }

  /** 删除单个任务：默认只删记录，deleteFile 为 true 时同时删除产物 */
  const removeItem = async (task: ConvertTask, deleteFile = false): Promise<void> => {
    const isHistory = task.id.startsWith('history:')
    try {
      await emitter.invoke('convert:history:remove', task.bvid, deleteFile)
      if (isHistory) {
        history.value = history.value.filter(record => record.bvid !== task.bvid)
      } else {
        tasks.value.delete(task.bvid)
        tasks.value = new Map(tasks.value)
      }
      toastSuccess(deleteFile ? '已删除转换记录和文件' : '已删除转换记录')
    } catch (error) {
      const message = toErrorMessage(error)
      toastError(`删除失败: ${message}`)
    }
  }

  /** 按 bvid 列表批量删除转换记录（支持合集一键删除），默认仅删记录 */
  const removeByBvids = async (bvids: string[], deleteFile = false): Promise<void> => {
    const uniqueBvids = [...new Set(bvids.filter(Boolean))]
    if (uniqueBvids.length === 0) return
    try {
      const results = await Promise.allSettled(
        uniqueBvids.map(bvid => emitter.invoke('convert:history:remove', bvid, deleteFile))
      )
      const succeeded = uniqueBvids.filter((_, index) => results[index].status === 'fulfilled')
      if (succeeded.length > 0) {
        const bvidSet = new Set(succeeded)
        history.value = history.value.filter(record => !bvidSet.has(record.bvid))
        const next = new Map(tasks.value)
        for (const bvid of bvidSet) next.delete(bvid)
        tasks.value = next
      }
      const rejected = results.find(result => result.status === 'rejected')
      if (rejected && rejected.status === 'rejected') {
        throw rejected.reason
      }
      toastSuccess(deleteFile ? '已删除转换记录和文件' : '已删除转换记录')
    } catch (error) {
      const message = toErrorMessage(error)
      toastError(`删除失败: ${message}`)
    }
  }

  // 全局只注册一份 process 事件监听
  if (!listenersRegistered) {
    listenersRegistered = true

    ipc.on('convert:start', () => {
      runStatus.value = 'scanning'
    })

    ipc.on('convert:ready', (_, { bvs }) => {
      runStatus.value = 'processing'
      const next = new Map<string, ConvertTask>()
      bvs.forEach(bv => {
        next.set(bv.bvid, {
          id: bv.bvid,
          bvid: bv.bvid,
          title: bv.title || bv.fileInfo.fileName,
          fileName: bv.fileInfo.fileName,
          filePath: bv.fileInfo.filePath,
          outputPath: '',
          type: bv.type,
          uname: bv.uname,
          unameFace: bv.unameFace || '',
          groupTitle: bv.groupTitle,
          sourceDir: bv.fileInfo.dirPath,
          coverUrl: bv.coverUrl || '',
          coverPath: bv.coverPath || '',
          status: 'waiting',
          progress: 0,
          finished: false,
          message: '',
          sourceExists: true,
          startedAt: Date.now(),
          updatedAt: Date.now()
        })
      })
      tasks.value = next
    })

    ipc.on('convert:item:start', (_, { bv, outputPath }) => {
      const existing = tasks.value.get(bv.bvid)
      if (existing) {
        existing.outputPath = outputPath ?? ''
        existing.unameFace = bv.unameFace || existing.unameFace || ''
        existing.coverUrl = bv.coverUrl || existing.coverUrl || ''
        existing.coverPath = bv.coverPath || existing.coverPath || ''
        existing.sourceExists = true
        existing.startedAt ??= Date.now()
      } else {
        tasks.value.set(bv.bvid, {
          id: bv.bvid,
          bvid: bv.bvid,
          title: bv.title || bv.fileInfo.fileName,
          fileName: bv.fileInfo.fileName,
          filePath: bv.fileInfo.filePath,
          outputPath: outputPath ?? '',
          type: bv.type,
          uname: bv.uname,
          unameFace: bv.unameFace || '',
          groupTitle: bv.groupTitle,
          sourceDir: bv.fileInfo.dirPath,
          coverUrl: bv.coverUrl || '',
          coverPath: bv.coverPath || '',
          status: 'waiting',
          progress: 0,
          finished: false,
          message: '',
          sourceExists: true,
          startedAt: Date.now(),
          updatedAt: Date.now()
        })
      }
    })

    ipc.on('convert:item:progress', (_, { bvid, type, progress }) => {
      const task = tasks.value.get(bvid)
      if (task) {
        task.status = type
        task.progress = progress
      }
    })

    ipc.on('convert:item:end', (_, { bvid, success, message, skipped, durationMs, fileSize, outputPath }) => {
      const task = tasks.value.get(bvid)
      if (task) {
        task.finished = success
        task.status = success ? (skipped ? 'skipped' : 'success') : 'fail'
        task.progress = success ? 100 : 0
        task.message = message
        task.durationMs = durationMs ?? null
        task.fileSize = fileSize ?? null
        task.fileExists = success ? (fileSize ?? 0) > 0 : false
        task.outputPath = outputPath ?? task.outputPath ?? ''
        task.updatedAt = Date.now()
      }
    })

    ipc.on('convert:success', (_, { count }) => {
      runStatus.value = 'success'
      successCount.value = count.success
      failCount.value = count.fail
      showToast(count.fail > 0 ? 'warn' : 'success', `转换完成：成功 ${count.success}，失败 ${count.fail}`)
      // 保留 live 任务，只更新内部状态，保证从扫描到完成的列表顺序不变；
      // 后台加载历史仅用于对账（文件存在性等），不会替换 live 列表
      void loadHistory()
    })

    ipc.on('convert:broke', (_, { reason }) => {
      runStatus.value = 'error'
      errorMessage.value = reason
      toastError(reason)
      void loadHistory()
    })

    ipc.on('convert:prescan:done', () => {
      hasScanned.value = true
      void loadHistory()
    })
  }

  return {
    tasks,
    history,
    runStatus,
    errorMessage,
    successCount,
    failCount,
    hasScanned,
    entireList,
    pendingCount,
    prescan,
    scanAndConvert,
    start,
    loadHistory,
    clearHistory,
    clearFinishedHistory,
    removeItem,
    removeByBvids
  }
})
