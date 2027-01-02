import { IpcRendererEvents } from '@shared/ipc/events'
import type { StartupProgress } from '@shared/startup'
import type { Pages } from '@shared/types'
import { app, BrowserWindow, dialog, Menu, nativeImage, nativeTheme, shell, Tray } from 'electron'
import path from 'node:path'
import { pages } from '../config/page'
import { isMacTrayTemplate, resolveTrayIconFileName } from '../utils/tray-icon'
import ConfigManager from './ConfigManager'
import IPCManager from './IPCManager'
import logger from './Logger'
import SplashView from './SplashView'

type Windows = { [k: keyof Pages]: BrowserWindow | null }

export type PendingTaskSummary = {
  count: number
}

export type QuitAction = 'quit' | 'restart'

export default class WindowManager {
  // windows 窗口集合
  windows: Windows
  // 程序 Quit 标识
  willQuit: boolean
  // 关闭窗口时是否隐藏到托盘（支持运行时切换）
  closeToHide: boolean
  // 全局配置管理
  configManager: ConfigManager
  // ipc通信管理
  ipcManager: IPCManager
  // 托盘实例（保持引用防止被 GC）
  tray: Tray | null
  // 托盘深浅主题监听是否已绑定，避免重复注册或退出时泄漏
  private trayThemeBound = false
  private readonly onNativeThemeUpdated = (): void => this.updateTrayIcon()
  // 失焦隐藏是否已绑定，避免 openWindow / 配置变更重复注册
  private windowBlurBound: boolean
  // 启动阶段覆盖在主窗口上的欢迎层
  private startupSplash: SplashView | null = null
  private mainContentReady = false
  private pendingTasksProvider: (() => PendingTaskSummary) | null = null
  private quitPromptOpen = false
  private quitConfirmed = false
  private quitCleanupDone = false
  private quitBypassTimer: ReturnType<typeof setTimeout> | null = null

  constructor(configManager: ConfigManager, ipcManager: IPCManager) {
    this.configManager = configManager
    this.ipcManager = ipcManager
    this.windows = {}
    this.willQuit = false
    this.closeToHide = this.configManager.store.get('bind-close-to-hide') ?? true
    this.tray = null
    this.windowBlurBound = false
    app.on('before-quit', event => this.handleBeforeQuit(event))
  }

  /**
   * 注册未完成任务检测提供器
   */
  public setPendingTasksProvider(provider: () => PendingTaskSummary): void {
    this.pendingTasksProvider = provider
  }

  private getPendingTasks(): PendingTaskSummary | null {
    const summary = this.pendingTasksProvider?.()
    if (!summary || summary.count <= 0) return null
    return summary
  }

  private async promptPendingTasks(summary: PendingTaskSummary, action: QuitAction): Promise<boolean> {
    const actionLabel = action === 'restart' ? '重启应用' : '退出应用'
    const options = {
      type: 'warning' as const,
      title: '仍有未完成的任务',
      message: `仍有 ${summary.count} 个任务尚未完成`,
      detail: `${actionLabel}会中断当前处理，确定要继续吗？`,
      buttons: ['取消', action === 'restart' ? '仍要重启' : '仍要退出'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    }
    const win = this.windows.main
    const parent = win && !win.isDestroyed() && win.isVisible() ? win : undefined
    try {
      const result = parent ? await dialog.showMessageBox(parent, options) : await dialog.showMessageBox(options)
      return result.response === 1
    } catch (error) {
      logger.error('显示退出确认对话框失败:', error)
      return false
    }
  }

  private handleBeforeQuit(event: Electron.Event): void {
    if (this.quitConfirmed) {
      this.performQuitCleanup()
      return
    }

    const pending = this.getPendingTasks()
    if (!pending) {
      this.quitConfirmed = true
      this.performQuitCleanup()
      return
    }

    event.preventDefault()
    this.setWillQuit(false)
    if (this.quitPromptOpen) return
    this.quitPromptOpen = true
    void this.promptPendingTasks(pending, 'quit').then(confirmed => {
      this.quitPromptOpen = false
      if (!confirmed) return
      this.quitConfirmed = true
      this.performQuitCleanup()
      app.quit()
    })
  }

  /**
   * 更新重启前确认未完成任务，确认后允许下一次退出跳过重复提示
   */
  public async confirmQuitForRestart(): Promise<boolean> {
    if (this.quitPromptOpen) return false
    const pending = this.getPendingTasks()
    if (!pending) return true

    this.quitPromptOpen = true
    try {
      const confirmed = await this.promptPendingTasks(pending, 'restart')
      if (confirmed) this.armQuitBypass()
      return confirmed
    } finally {
      this.quitPromptOpen = false
    }
  }

  private armQuitBypass(): void {
    this.quitConfirmed = true
    if (this.quitBypassTimer) clearTimeout(this.quitBypassTimer)
    this.quitBypassTimer = setTimeout(() => {
      this.quitBypassTimer = null
      if (!this.quitCleanupDone) this.quitConfirmed = false
    }, 15_000)
  }

  private performQuitCleanup(): void {
    if (this.quitCleanupDone) return
    this.quitCleanupDone = true
    if (this.quitBypassTimer) {
      clearTimeout(this.quitBypassTimer)
      this.quitBypassTimer = null
    }
    this.destroyStartupSplash()
    this.configManager.removeAllChangedListener()
    this.unbindWindowBlur()
    this.ipcManager.dispose()
    if (this.trayThemeBound) {
      nativeTheme.removeListener('updated', this.onNativeThemeUpdated)
      this.trayThemeBound = false
    }
    this.tray?.destroy()
    this.tray = null
    this.setWillQuit(true)
  }

  getPageOptions<T extends keyof Pages>(pageName: T): Pages[T] {
    return pages[pageName]
  }

  openWindow<T extends keyof Pages>(pageName: T): BrowserWindow {
    const existedWindow = this.windows[pageName]
    if (existedWindow) {
      if (pageName === 'main' && !this.mainContentReady && !this.startupSplash) return existedWindow
      existedWindow.show()
      existedWindow.focus()
      return existedWindow
    }

    const page = this.getPageOptions(pageName)
    const createdWindow = this.createWindowBase(pageName)
    this.windows[pageName] = createdWindow
    if (pageName === 'main') this.mainContentReady = true
    this.setupPageWebContents(createdWindow, page)
    createdWindow.once('ready-to-show', () => {
      createdWindow.show()
      if (pageName === 'main') this.maybeOpenDevTools(createdWindow)
    })
    void createdWindow.loadURL(page.url)
    return createdWindow
  }

  /**
   * 启动阶段：创建主窗口壳并挂上独立渲染进程的欢迎层，窗口立刻显示
   */
  public showStartupWindow(): void {
    if (this.windows.main) return
    this.mainContentReady = false
    const win = this.createWindowBase('main')
    this.windows.main = win
    try {
      const splash = new SplashView()
      this.startupSplash = splash
      splash.attach(win)
      void splash.load()
      win.show()
    } catch (error) {
      logger.warn('创建启动欢迎层失败，改为等待主界面就绪后显示', error)
      this.startupSplash = null
    }
  }

  /**
   * IPC 就绪后再加载主窗口的 Vue 渲染层，加载期间欢迎层仍覆盖在最上层
   */
  public loadMainWindow(): void {
    const win = this.windows.main
    if (!win || win.isDestroyed()) return
    const page = this.getPageOptions('main')
    this.setupPageWebContents(win, page)
    void win.loadURL(page.url)
  }

  public updateStartupProgress(progress: StartupProgress): void {
    this.startupSplash?.update(progress)
  }

  /** 渲染层首屏已可显示：移除欢迎层并聚焦主界面 */
  public notifyRendererReady(): void {
    this.mainContentReady = true
    this.revealMainWindow()
  }

  private revealMainWindow(): void {
    const splash = this.startupSplash
    this.startupSplash = null
    splash?.finishAndRemove()
    const win = this.windows.main
    if (!win || win.isDestroyed()) return
    if (!win.isVisible()) win.show()
    win.focus()
    if (!win.webContents.isDestroyed()) win.webContents.focus()
    this.maybeOpenDevTools(win)
  }

  private createWindowBase<T extends keyof Pages>(pageName: T): BrowserWindow {
    const page = this.getPageOptions(pageName)
    const createdWindow = new BrowserWindow({ ...page.attrs })

    // 窗口关闭时的特殊处理
    createdWindow.on('close', event => {
      if (this.closeToHide && !this.willQuit) {
        event.preventDefault()
        if (createdWindow.isFullScreen()) {
          createdWindow.once('leave-full-screen', () => createdWindow.hide())
          createdWindow.setFullScreen(false)
        } else {
          createdWindow.hide()
        }
      }
    })

    if (this.configManager.store.get('auto-hide-window')) {
      this.bindWindowBlur()
    }

    createdWindow.on('closed', () => {
      this.windows[pageName] = null
      if (pageName === 'main') {
        this.destroyStartupSplash()
        this.mainContentReady = false
      }
    })

    return createdWindow
  }

  private setupPageWebContents(win: BrowserWindow, page: Pages[keyof Pages]): void {
    const appUrl = page.url
    win.webContents.on('will-navigate', (event, url) => {
      if (!isAllowedNavigation(url, appUrl)) {
        event.preventDefault()
      }
    })
    win.webContents.on('will-redirect', (event, url) => {
      if (!isAllowedNavigation(url, appUrl)) {
        event.preventDefault()
      }
    })
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://')) {
        void shell.openExternal(url)
      }
      return { action: 'deny' }
    })
  }

  private maybeOpenDevTools(win: BrowserWindow): void {
    const page = this.getPageOptions('main')
    if (app.isPackaged || !page.openDevTools) return
    if (win.isDestroyed() || win.webContents.isDestroyed()) return
    if (win.webContents.isDevToolsOpened()) return
    win.webContents.openDevTools({
      mode: 'undocked',
      activate: true
    })
  }

  private destroyStartupSplash(): void {
    const splash = this.startupSplash
    this.startupSplash = null
    splash?.destroy()
  }

  /**
   * 设置关闭窗口时是否隐藏到托盘
   */
  setCloseToHide(value: boolean): void {
    this.closeToHide = value
  }

  private createTrayImage(): Electron.NativeImage {
    const fileName = resolveTrayIconFileName(process.platform, nativeTheme.shouldUseDarkColors)
    const iconPath = app.isPackaged
      ? path.join(process.resourcesPath, 'resources', fileName)
      : path.join(app.getAppPath(), 'resources', fileName)
    // macOS 使用预制 16x16 / @2x 32x32 模板图，不调用 resize 以保留 Retina 清晰度
    const image = nativeImage.createFromPath(iconPath)
    if (image.isEmpty()) {
      logger.warn(`托盘图标加载失败: ${iconPath}`)
      return image
    }
    if (isMacTrayTemplate(process.platform)) {
      image.setTemplateImage(true)
    }
    return image
  }

  private updateTrayIcon(): void {
    if (!this.tray) return
    const image = this.createTrayImage()
    if (!image.isEmpty()) {
      this.tray.setImage(image)
    }
  }

  /**
   * 初始化托盘（显示主窗口 / 退出），幂等
   */
  initTray(): void {
    if (this.tray) return

    const image = this.createTrayImage()
    if (image.isEmpty()) return

    this.tray = new Tray(image)
    this.tray.setToolTip('BiliMux')
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: '显示主窗口',
          click: () => this.openWindow('main')
        },
        { type: 'separator' },
        {
          label: '退出',
          click: () => {
            this.setWillQuit(true)
            app.quit()
          }
        }
      ])
    )
    this.tray.on('click', () => this.openWindow('main'))
    if (!isMacTrayTemplate(process.platform) && !this.trayThemeBound) {
      nativeTheme.on('updated', this.onNativeThemeUpdated)
      this.trayThemeBound = true
    }
    logger.info('托盘已初始化')
  }

  onWindowBlur(_: Electron.Event, window: Electron.BrowserWindow) {
    window.hide()
  }

  bindWindowBlur() {
    if (this.windowBlurBound) return
    app.on('browser-window-blur', this.onWindowBlur)
    this.windowBlurBound = true
  }

  unbindWindowBlur() {
    if (!this.windowBlurBound) return
    app.removeListener('browser-window-blur', this.onWindowBlur)
    this.windowBlurBound = false
  }

  getWindowList(): BrowserWindow[] {
    return Object.values(this.windows).filter(window => !!window)
  }

  sendCommandToAll<T extends keyof IpcRendererEvents>(
    command: Extract<T, string>,
    ...args: IpcRendererEvents[T]
  ): void {
    this.getWindowList().forEach(window => {
      if (window.isDestroyed() || window.webContents.isDestroyed()) return
      this.ipcManager.mainEmitter.send(window.webContents, command, ...args)
    })
  }

  setWillQuit(value: boolean): void {
    this.willQuit = value
  }
}

function isAllowedNavigation(url: string, appUrl: string): boolean {
  try {
    const next = new URL(url)
    const app = new URL(appUrl)
    if (next.protocol === 'file:' && app.protocol === 'file:') {
      return path.normalize(decodeURIComponent(next.pathname)) === path.normalize(decodeURIComponent(app.pathname))
    }
    return next.origin === app.origin
  } catch {
    return false
  }
}
