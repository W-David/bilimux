import { LogLevel } from 'electron-log'
import path from 'node:path'
import { app } from 'electron/main'
import { clampConcurrent } from '@shared/concurrent'
import type { ConfigOptions, DownloadConfigOptions } from '@shared/types'
import AutoLauncher from './core/AutoLauncher'
import { ComposEngine, ConvertTaskResult } from './core/ComposEngine'
import ConfigManager from './core/ConfigManager'
import Context from './core/Context'
import CookieSession from './core/CookieSession'
import ConvertHistoryStore from './core/ConvertHistoryStore'
import DownloadHistoryStore from './core/DownloadHistoryStore'
import DownloadManager from './core/DownloadManager'
import HttpClient from './core/HttpClient'
import ImageCache from './core/ImageCache'
import IPCManager from './core/IPCManager'
import logger from './core/Logger'
import ProcessQueue from './core/ProcessQueue'
import RequestCacheStore from './core/RequestCacheStore'
import RequestService from './core/RequestService'
import UpdateManager from './core/UpdateManager'
import WindowManager from './core/WindowManager'
import { registerIpcHandlers } from './ipc'

export default class Application {
  context: Context
  autoLauncher: AutoLauncher
  configManager: ConfigManager
  windowManager: WindowManager
  ipcManager: IPCManager
  composEngine: ComposEngine
  updateManager: UpdateManager
  httpClient: HttpClient
  requestCacheStore: RequestCacheStore
  requestService: RequestService
  imageCache: ImageCache
  cookieSession: CookieSession
  processQueue: ProcessQueue<ConvertTaskResult>
  convertHistoryStore: ConvertHistoryStore
  downloadHistoryStore: DownloadHistoryStore
  downloadManager: DownloadManager

  constructor() {
    this.context = new Context()

    this.autoLauncher = new AutoLauncher()

    this.configManager = new ConfigManager(this.context)

    this.setupLogger()

    this.ipcManager = new IPCManager()

    this.windowManager = new WindowManager(this.configManager, this.ipcManager)
    this.windowManager.showStartupWindow()
    this.windowManager.updateStartupProgress({
      stage: 'services',
      label: '正在启动',
      percent: 20
    })

    this.httpClient = new HttpClient()
    this.requestCacheStore = new RequestCacheStore(path.join(app.getPath('userData'), 'request-cache.db'))
    this.requestService = new RequestService(this.httpClient, undefined, this.requestCacheStore)
    this.imageCache = new ImageCache(this.configManager)
    this.cookieSession = new CookieSession(this.httpClient)
    this.windowManager.updateStartupProgress({
      stage: 'services',
      label: '正在启动',
      percent: 28
    })

    this.downloadHistoryStore = new DownloadHistoryStore()
    this.convertHistoryStore = new ConvertHistoryStore()
    this.windowManager.updateStartupProgress({
      stage: 'services',
      label: '正在启动',
      percent: 35
    })

    this.processQueue = new ProcessQueue({
      concurrency: clampConcurrent(this.configManager.getStore()['convert-config'].concurrent)
    })

    this.composEngine = new ComposEngine(this.processQueue, this.configManager, this.convertHistoryStore)

    this.initComposEngine()

    this.downloadManager = new DownloadManager(
      this.httpClient,
      this.configManager,
      this.composEngine,
      this.downloadHistoryStore,
      this.requestService
    )
    this.initDownloadEvents()

    this.windowManager.setPendingTasksProvider(() => {
      if (!app.isPackaged && process.env.BILIMUX_QUIT_GUARD_MOCK === '1') {
        return { downloads: 2, converting: true }
      }
      return {
        downloads: this.downloadManager.getUnfinishedTaskCount(),
        converting: this.composEngine.hasRunningTask()
      }
    })

    this.updateManager = new UpdateManager()

    this.handleConfigEvents()

    registerIpcHandlers(this)
    this.windowManager.updateStartupProgress({
      stage: 'services',
      label: '正在启动',
      percent: 40
    })

    logger.info('Application 启动完成')
  }

  /**
   * 注册自定义协议处理器（须在打开主窗口之前调用）
   */
  public registerProtocols(): void {
    this.imageCache.registerProtocol()
  }

  /**
   * 窗口就绪后后台缓存扫描（含对账），不阻塞启动
   */
  public async prescanOnStartup(): Promise<void> {
    try {
      const result = await this.composEngine.prescan()
      this.windowManager.sendCommandToAll('convert:prescan:done', result)
    } catch (error) {
      logger.error('启动缓存扫描失败', error)
    }
  }

  setupLogger(): void {
    const logLevel = this.configManager.store.get('log-level')
    logger.transports.file.level = logLevel

    this.configManager.onChangedListener('log-level', nv => {
      logger.transports.file.level = nv as LogLevel
    })
  }

  initComposEngine(): void {
    this.composEngine.on('convert:item:start', data => {
      this.windowManager.sendCommandToAll('convert:item:start', data)
    })
    this.composEngine.on('convert:item:progress', data => {
      this.windowManager.sendCommandToAll('convert:item:progress', data)
    })
    this.composEngine.on('convert:item:end', data => {
      this.windowManager.sendCommandToAll('convert:item:end', data)
    })
    this.composEngine.on('convert:start', () => {
      this.windowManager.sendCommandToAll('convert:start')
    })
    this.composEngine.on('convert:ready', data => {
      this.windowManager.sendCommandToAll('convert:ready', data)
    })
    this.composEngine.on('convert:broke', data => {
      this.windowManager.sendCommandToAll('convert:broke', data)
    })
    this.composEngine.on('convert:success', data => {
      this.windowManager.sendCommandToAll('convert:success', data)
    })
  }

  initDownloadEvents(): void {
    this.downloadManager.on('download:item:start', data => {
      this.windowManager.sendCommandToAll('download:item:start', data)
    })
    this.downloadManager.on('download:item:progress', data => {
      this.windowManager.sendCommandToAll('download:item:progress', data)
    })
    this.downloadManager.on('download:item:end', data => {
      this.windowManager.sendCommandToAll('download:item:end', data)
    })
  }

  handleConfigEvents(): void {
    this.configManager.onChangedListener('open-at-login', val => {
      val ? this.autoLauncher.enable() : this.autoLauncher.disable()
    })
    this.configManager.onChangedListener('auto-hide-window', val => {
      val ? this.windowManager.bindWindowBlur() : this.windowManager.unbindWindowBlur()
    })
    this.configManager.onChangedListener('bind-close-to-hide', val => {
      this.windowManager.setCloseToHide(Boolean(val))
    })
    this.configManager.onChangedListener('convert-config', val => {
      const convertConfig = val as ConfigOptions
      this.processQueue.setConcurrency(clampConcurrent(convertConfig.concurrent))
    })
    this.configManager.onChangedListener('download-config', val => {
      const downloadConfig = val as DownloadConfigOptions
      this.downloadManager.setConcurrency(downloadConfig.concurrent)
    })
  }
}
