import { emitter, ipc } from '@renderer/ipc'
import { toastError, toastInfo } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import type { UpdateInfo } from 'electron-updater'
import logger from 'electron-log/renderer'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export type UpdatePhase = 'idle' | 'available' | 'downloading' | 'ready'

const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

export const useUpdateStore = defineStore('update', () => {
  const phase = ref<UpdatePhase>('idle')
  const updateVersion = ref('')
  const downloadProgress = ref(0)
  const checking = ref(false)
  const restarting = ref(false)
  const toastSeq = ref(0)

  const unsubscribes: (() => void)[] = []
  let initialized = false
  let autoCheckTimer: ReturnType<typeof setInterval> | null = null

  const registerSubscribe = (fn: () => void): void => {
    unsubscribes.push(fn)
  }

  const unregisterSubscribes = (): void => {
    unsubscribes.forEach(fn => fn())
    unsubscribes.length = 0
  }

  const applyAvailable = (info: Pick<UpdateInfo, 'version'>): void => {
    if (phase.value === 'downloading' || phase.value === 'ready') return
    updateVersion.value = info.version
    downloadProgress.value = 0
    phase.value = 'available'
    toastSeq.value += 1
  }

  const clearAvailable = (): void => {
    if (phase.value !== 'available') return
    phase.value = 'idle'
    updateVersion.value = ''
    downloadProgress.value = 0
  }

  const checkUpdates = async (options: { manual?: boolean } = {}): Promise<void> => {
    const manual = options.manual === true
    if (checking.value) return
    if (!manual && (phase.value === 'downloading' || phase.value === 'ready')) return

    checking.value = true
    try {
      const result = await emitter.invoke('check-for-update')
      if (result?.isUpdateAvailable) {
        applyAvailable(result.updateInfo)
      } else if (manual) {
        clearAvailable()
        toastInfo('当前已是最新版本')
      }
    } catch (error) {
      const message = toErrorMessage(error)
      logger.error('检查更新失败:', message)
      if (manual) toastError('检查更新失败', { description: message })
    } finally {
      checking.value = false
    }
  }

  const startDownload = async (): Promise<void> => {
    if (phase.value !== 'available') return
    phase.value = 'downloading'
    downloadProgress.value = 0
    try {
      await emitter.invoke('download-update')
    } catch (error) {
      const message = toErrorMessage(error)
      logger.error('下载更新失败:', message)
      phase.value = 'available'
      downloadProgress.value = 0
      toastError('下载更新失败', { description: message })
    }
  }

  const restartAndInstall = async (): Promise<void> => {
    if (phase.value !== 'ready' || restarting.value) return
    restarting.value = true
    try {
      await emitter.invoke('quit-and-install')
    } catch (error) {
      restarting.value = false
      const message = toErrorMessage(error)
      logger.error('重启更新失败:', message)
      toastError('重启更新失败', { description: message })
    }
  }

  const init = (): void => {
    if (initialized) return
    initialized = true

    registerSubscribe(ipc.on('update:available', (_, info) => applyAvailable(info)))

    registerSubscribe(
      ipc.on('update:progress', (_, progress) => {
        if (phase.value === 'ready' || phase.value === 'idle') return
        phase.value = 'downloading'
        downloadProgress.value = clampPercent(progress.percent)
      })
    )

    registerSubscribe(
      ipc.on('update:downloaded', () => {
        downloadProgress.value = 100
        phase.value = 'ready'
        toastSeq.value += 1
      })
    )

    registerSubscribe(
      ipc.on('update:not-available', () => {
        if (phase.value !== 'downloading') return
        phase.value = 'available'
        downloadProgress.value = 0
        toastError('未找到可用更新', { description: '更新源暂未准备好，请稍后重试' })
      })
    )

    registerSubscribe(
      ipc.on('update:error', (_, message) => {
        logger.error('更新失败:', message)
        if (phase.value === 'downloading') {
          phase.value = 'available'
          downloadProgress.value = 0
          toastError('下载更新失败', { description: message })
          return
        }
        if (phase.value === 'ready' && restarting.value) {
          restarting.value = false
          toastError('重启更新失败', { description: message })
        }
      })
    )

    void checkUpdates()
    autoCheckTimer = setInterval(() => {
      void checkUpdates()
    }, AUTO_CHECK_INTERVAL_MS)
  }

  const destroy = (): void => {
    unregisterSubscribes()
    if (autoCheckTimer) {
      clearInterval(autoCheckTimer)
      autoCheckTimer = null
    }
    initialized = false
  }

  return {
    phase,
    updateVersion,
    downloadProgress,
    checking,
    restarting,
    toastSeq,
    checkUpdates,
    startDownload,
    restartAndInstall,
    init,
    destroy
  }
})
