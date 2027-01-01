import { app, shell, WebContents } from 'electron'
import { autoUpdater } from 'electron-updater'
import { loadSparkleBridgeForApp, type SparkleBridge, type SparkleBridgeEvent } from 'electron-sparkle-updater'
import { SPARKLE_FEED_URL, type UpdateProgress } from '@shared/update'
import logger from './Logger'

/** 仅在 Sparkle 桥接不可用时退回手动下载页 */
const RELEASE_PAGE_URL = 'https://github.com/W-David/bilimux/releases/latest'

export default class UpdateManager {
  private sender: WebContents | null = null
  private sparkle: SparkleBridge | null = null
  private sparkleReady: Promise<void> = Promise.resolve()
  private sparkleUpdateDownloaded = false

  constructor() {
    autoUpdater.logger = logger
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = process.platform !== 'darwin'

    this.setupListeners()

    if (process.platform === 'darwin' && app.isPackaged) {
      this.sparkleReady = this.initSparkle()
    }

    app.on('before-quit', () => {
      if (!this.sparkleUpdateDownloaded) return
      this.sparkleUpdateDownloaded = false
      this.sparkle?.installUpdateOnQuit()
    })

    app.once('will-quit', () => {
      this.sparkle?.setEventHandler(null)
      this.sparkle = null
    })
  }

  setSender(sender: WebContents) {
    this.sender = sender
  }

  private sendToRenderer(channel: string, ...args: unknown[]): void {
    if (!this.sender || this.sender.isDestroyed()) return
    this.sender.send(channel, ...args)
  }

  private async initSparkle(): Promise<void> {
    try {
      const bridge = await loadSparkleBridgeForApp(message => logger.info(`[Sparkle] ${message}`))
      if (!bridge) {
        logger.warn('Sparkle bridge unavailable')
        return
      }

      if (!bridge.init({ appcastUrl: SPARKLE_FEED_URL })) {
        logger.warn('Sparkle updater failed to initialize')
        return
      }

      bridge.setEventHandler(event => this.handleSparkleEvent(event))
      // 更新发现由 electron-updater 负责，Sparkle 只在用户点击“更新”后执行下载
      bridge.setAutomaticChecks(false)
      this.sparkle = bridge
      logger.info('Sparkle updater initialized')
    } catch (error) {
      logger.error('Sparkle updater initialization failed:', error)
    }
  }

  private handleSparkleEvent(event: SparkleBridgeEvent): void {
    switch (event.type) {
      case 'checking':
        break
      case 'update-available':
        this.sparkleUpdateDownloaded = false
        logger.info(`Sparkle found update: ${event.version ?? 'unknown'}`)
        break
      case 'download-progress': {
        const percent = typeof event.percent === 'number' && Number.isFinite(event.percent) ? event.percent : 0
        const progress: UpdateProgress = {
          percent: Math.min(100, Math.max(0, percent)),
          transferred: event.transferred,
          total: event.total,
          phase: event.phase === 'apply' ? 'apply' : 'download'
        }
        this.sendToRenderer('update:progress', progress)
        break
      }
      case 'update-downloaded':
        this.sparkleUpdateDownloaded = true
        this.sendToRenderer('update:downloaded')
        break
      case 'update-not-available':
        this.sendToRenderer('update:not-available')
        break
      case 'error':
        this.sparkleUpdateDownloaded = false
        logger.error('Sparkle update error:', event.message)
        this.sendToRenderer('update:error', event.message || '更新失败')
        break
      default:
        logger.info('Sparkle event:', event.type)
        break
    }
  }

  private setupListeners() {
    autoUpdater.on('update-available', info => {
      this.sendToRenderer('update:available', info)
    })

    autoUpdater.on('update-not-available', () => {
      this.sendToRenderer('update:not-available')
    })

    autoUpdater.on('error', err => {
      this.sendToRenderer('update:error', err.message)
    })

    autoUpdater.on('download-progress', progressObj => {
      const progress: UpdateProgress = {
        percent: progressObj.percent,
        transferred: progressObj.transferred,
        total: progressObj.total,
        phase: 'download'
      }
      this.sendToRenderer('update:progress', progress)
    })

    autoUpdater.on('update-downloaded', () => {
      this.sendToRenderer('update:downloaded')
    })
  }

  async checkForUpdates() {
    try {
      const result = await autoUpdater.checkForUpdates()
      return result
    } catch (error) {
      logger.error('Check for updates failed:', error)
      throw error
    }
  }

  async downloadUpdate(): Promise<string[]> {
    if (process.platform === 'darwin') {
      await this.sparkleReady
      if (!this.sparkle) {
        await shell.openExternal(RELEASE_PAGE_URL).catch(error => logger.error('Open release page failed:', error))
        throw new Error('应用内更新组件不可用，已打开 GitHub 发布页')
      }
      this.sparkle.checkForUpdates()
      return []
    }
    return autoUpdater.downloadUpdate()
  }

  async quitAndInstall(): Promise<void> {
    if (process.platform === 'darwin') {
      await this.sparkleReady
      if (!this.sparkle) {
        throw new Error('应用内更新组件不可用，请重新安装应用')
      }
      this.sparkleUpdateDownloaded = false
      this.sparkle.installUpdateNow()
      return
    }
    autoUpdater.quitAndInstall()
  }
}
