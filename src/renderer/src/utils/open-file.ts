import { isMissingFileMessage, syncLocalHistory } from '@renderer/composables/useHistorySync'
import { emitter } from '@renderer/ipc'
import { showToast } from '@renderer/utils/toast'

function notify(message: string, severity: 'error' | 'warn' = 'error'): void {
  showToast(severity, message)
}

export async function openLocalPath(targetPath: string, emptyMessage = '没有可播放的文件'): Promise<void> {
  if (!targetPath.trim()) {
    notify(emptyMessage, 'warn')
    return
  }
  try {
    const errMessage = await emitter.invoke('open-path', targetPath)
    if (!errMessage) return
    if (isMissingFileMessage(errMessage)) void syncLocalHistory({ force: true })
    notify(errMessage, errMessage.includes('已打开') ? 'warn' : 'error')
  } catch (error) {
    notify(error instanceof Error ? error.message : '无法打开这个文件，可能已被删除或损坏')
  }
}

export async function revealLocalPath(targetPath: string, emptyMessage = '没有可打开的文件位置'): Promise<void> {
  if (!targetPath.trim()) {
    notify(emptyMessage, 'warn')
    return
  }
  try {
    const errMessage = await emitter.invoke('open-folder', targetPath)
    if (!errMessage) return
    if (isMissingFileMessage(errMessage)) void syncLocalHistory({ force: true })
    notify(errMessage, errMessage.includes('已打开') ? 'warn' : 'error')
  } catch (error) {
    notify(error instanceof Error ? error.message : '无法打开文件所在位置')
  }
}
