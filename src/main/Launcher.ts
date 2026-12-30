import { app, Menu } from 'electron'
import { INITIAL_STARTUP_PROGRESS, type StartupProgress } from '@shared/startup'
import Application from './Application'
import ExceptionHandler from './core/ExceptionHandler'
import logger from './core/Logger'

const STARTUP_TIMEOUT_MS = 15_000

export default class Launcher {
  application: Application | null = null
  exceptionHandler: ExceptionHandler
  private startupProgress: StartupProgress = { ...INITIAL_STARTUP_PROGRESS }
  private startupReady = false
  private startupTimer: NodeJS.Timeout | null = null

  constructor() {
    this.exceptionHandler = new ExceptionHandler()
    this.makeSingleInstance(() => this.init())
  }

  makeSingleInstance(callback: () => void): void {
    const lock = app.requestSingleInstanceLock()
    if (!lock) {
      app.quit()
      return
    }

    app.on('second-instance', () => {
      this.focusPrimaryWindow()
    })
    callback && callback()
  }

  init(): void {
    // 启动程序异常处理
    this.exceptionHandler.setup()
    app
      .whenReady()
      .then(() => this.bootstrap())
      .catch(error => {
        logger.error('启动失败', error)
        app.quit()
      })

    app.on('before-quit', () => {
      this.clearStartupTimer()
      this.application?.imageCache.dispose()
    })
    app.on('window-all-closed', () => {
      if (process.platform !== 'darwin') {
        app.quit()
      }
    })
  }

  private async bootstrap(): Promise<void> {
    app.setAppUserModelId('com.rushwang.bilimux')
    if (process.platform !== 'darwin') {
      Menu.setApplicationMenu(null)
    }

    // Application 构造早期会创建主窗口壳并挂上欢迎层，窗口立刻显示
    const application = new Application()
    this.application = application

    application.ipcManager.mainIpc.on('startup:report', (_event, progress) => {
      this.updateProgress(progress)
    })
    application.ipcManager.mainIpc.on('startup:ready', () => {
      this.handleRendererReady()
    })

    application.registerProtocols()
    // 登录态检查与主窗口加载并行，避免首屏内容额外等一次网络往返
    application.cookieSession.warmUpEnsure()

    this.updateProgress({ stage: 'window', label: '正在加载界面', percent: 45 })
    application.windowManager.loadMainWindow()
    application.windowManager.initTray()
    void application.prescanOnStartup()

    this.startupTimer = setTimeout(() => {
      if (this.startupReady) return
      logger.warn(`启动等待超过 ${STARTUP_TIMEOUT_MS}ms，强制显示主窗口`)
      this.updateProgress({ stage: 'page', label: '正在准备内容', percent: 95 })
      this.revealMainWindow()
    }, STARTUP_TIMEOUT_MS)

    app.on('activate', () => {
      this.focusPrimaryWindow()
    })
  }

  private updateProgress(progress: StartupProgress): void {
    const percent = Math.min(100, Math.max(this.startupProgress.percent, progress.percent))
    this.startupProgress = { ...progress, percent }
    this.application?.windowManager.updateStartupProgress(this.startupProgress)
  }

  private handleRendererReady(): void {
    if (this.startupReady) return
    this.startupReady = true
    this.clearStartupTimer()
    this.updateProgress({ stage: 'ready', label: '准备就绪', percent: 100 })
    this.revealMainWindow()
  }

  private revealMainWindow(): void {
    this.application?.windowManager.notifyRendererReady()
  }

  private clearStartupTimer(): void {
    if (!this.startupTimer) return
    clearTimeout(this.startupTimer)
    this.startupTimer = null
  }

  private focusPrimaryWindow(): void {
    if (!this.application) return
    this.application.windowManager.openWindow('main')
  }
}
