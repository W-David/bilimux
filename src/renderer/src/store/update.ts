import { emitter, ipc } from '@renderer/ipc'
import { toastError, toastInfo, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import type { UpdateInfo } from 'electron-updater'
import logger from 'electron-log/renderer'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export type UpdatePhase = 'idle' | 'available' | 'downloading' | 'ready'

const AUTO_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
const IS_MOCK_UPDATE = import.meta.env.DEV && import.meta.env.VITE_UPDATE_MOCK === '1'
const MOCK_UPDATE_VERSION = '2.5.0'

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
  let mockCheckTimer: ReturnType<typeof setTimeout> | null = null
  let mockProgressTimer: ReturnType<typeof setInterval> | null = null
  let mockCompleteTimer: ReturnType<typeof setTimeout> | null = null
  let mockRestartTimer: ReturnType<typeof setTimeout> | null = null

  const clearMockTimers = (): void => {
    if (mockCheckTimer) {
      clearTimeout(mockCheckTimer)
      mockCheckTimer = null
    }
    if (mockProgressTimer) {
      clearInterval(mockProgressTimer)
      mockProgressTimer = null
    }
    if (mockCompleteTimer) {
      clearTimeout(mockCompleteTimer)
      mockCompleteTimer = null
    }
    if (mockRestartTimer) {
      clearTimeout(mockRestartTimer)
      mockRestartTimer = null
    }
  }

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
    if (IS_MOCK_UPDATE) {
      if (phase.value !== 'idle') {
        checking.value = false
        return
      }
      if (mockCheckTimer) clearTimeout(mockCheckTimer)
      mockCheckTimer = setTimeout(() => {
        mockCheckTimer = null
        applyAvailable({ version: MOCK_UPDATE_VERSION })
        checking.value = false
      }, 450)
      return
    }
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
    if (IS_MOCK_UPDATE) {
      let percent = 0
      if (mockProgressTimer) clearInterval(mockProgressTimer)
      mockProgressTimer = setInterval(() => {
        percent = Math.min(100, percent + 4)
        downloadProgress.value = percent
        if (percent < 100) return
        if (mockProgressTimer) {
          clearInterval(mockProgressTimer)
          mockProgressTimer = null
        }
        mockCompleteTimer = setTimeout(() => {
          mockCompleteTimer = null
          phase.value = 'ready'
        }, 320)
      }, 200)
      return
    }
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
    if (IS_MOCK_UPDATE) {
      mockRestartTimer = setTimeout(() => {
        mockRestartTimer = null
        restarting.value = false
        phase.value = 'idle'
        updateVersion.value = ''
        downloadProgress.value = 0
        toastSuccess('模拟更新完成', { description: '开发模式：已模拟重启并安装新版本' })
      }, 1200)
      return
    }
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

    if (IS_MOCK_UPDATE) {
      void checkUpdates()
      return
    }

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
    clearMockTimers()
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
