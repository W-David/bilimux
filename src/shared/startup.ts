export type StartupStage = 'splash' | 'services' | 'window' | 'preference' | 'auth' | 'page' | 'ready'

export type StartupProgress = {
  stage: StartupStage
  label: string
  percent: number
  /** Splash 退场标记 */
  done?: boolean
}

export const INITIAL_STARTUP_PROGRESS: StartupProgress = {
  stage: 'splash',
  label: '正在启动',
  percent: 5
}
