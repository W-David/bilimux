import { emitter } from '@renderer/ipc'
import type { StartupProgress } from '@shared/startup'

export function reportStartupProgress(progress: StartupProgress): void {
  emitter.send('startup:report', progress)
}

export function notifyStartupReady(): void {
  emitter.send('startup:ready')
}
