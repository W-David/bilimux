import { mittbus } from '@renderer/ipc'
import type { ExternalToast } from 'vue-sonner'

export type ToastSeverity = 'info' | 'success' | 'warn' | 'error'

export function showToast(severity: ToastSeverity, message: string, data?: ExternalToast): void {
  if (data) {
    mittbus.emit('toast:add', { severity, message, data })
    return
  }
  mittbus.emit('toast:add', { severity, message })
}

export const toastInfo = (message: string, data?: ExternalToast): void => showToast('info', message, data)
export const toastSuccess = (message: string, data?: ExternalToast): void => showToast('success', message, data)
export const toastWarn = (message: string, data?: ExternalToast): void => showToast('warn', message, data)
export const toastError = (message: string, data?: ExternalToast): void => showToast('error', message, data)
