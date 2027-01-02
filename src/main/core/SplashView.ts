import { WebContentsView, type BrowserWindow } from 'electron'
import type { StartupProgress } from '@shared/startup'
import { getThemePreset } from '@shared/theme'
import logger from './Logger'

const LOAD_FALLBACK_MS = 1500
const FADE_OUT_MS = 180
const BAR_COMPLETE_MS = 420
const DEFAULT_BG = getThemePreset().background

const SPLASH_HTML = `
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" />
  <title>BiliMux</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      overflow: hidden;
      background: ${DEFAULT_BG};
      color: #f3f4f6;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
      user-select: none;
      cursor: default;
    }
    .splash {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: ${DEFAULT_BG};
      transition: opacity 0.16s ease, transform 0.16s ease;
      -webkit-app-region: drag;
    }
    body.is-leaving .splash {
      opacity: 0;
      transform: scale(0.985);
    }
    .content {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .app-icon {
      width: 160px;
      height: 160px;
      filter: drop-shadow(0 14px 30px rgba(0, 0, 0, 0.35));
      animation: breathe 3.6s ease-in-out infinite;
      will-change: transform;
    }
    .app-icon svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .progress-track {
      width: 136px;
      height: 8px;
      margin-top: 24px;
      overflow: hidden;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
    }
    .progress-fill {
      width: 0%;
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #9ca3af, #f4f4f5);
      transition: width 0.42s cubic-bezier(0.22, 1, 0.36, 1);
      will-change: width;
    }
    @keyframes breathe {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.018); }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <div class="splash">
    <div class="content">
      <div class="app-icon" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="72 72 880 880">
          <defs>
            <linearGradient id="splash-ti-l" x1="0.15" y1="0.05" x2="0.78" y2="0.95">
              <stop offset="0%" stop-color="#F7F8FA" />
              <stop offset="55%" stop-color="#DFE2E8" />
              <stop offset="100%" stop-color="#B6BBC5" />
            </linearGradient>
            <linearGradient id="splash-ti-r" x1="0.2" y1="0.05" x2="0.85" y2="0.95">
              <stop offset="0%" stop-color="#848A96" />
              <stop offset="55%" stop-color="#5B606A" />
              <stop offset="100%" stop-color="#3E424A" />
            </linearGradient>
            <mask id="splash-play-cut">
              <rect width="1024" height="1024" fill="#fff" />
              <path d="M 435.2 424.6 A 20.0 20.0 0 0 1 465.2 407.3 L 616.6 494.7 A 20.0 20.0 0 0 1 616.6 529.3 L 465.2 616.7 A 20.0 20.0 0 0 1 435.2 599.4 Z" fill="#000" />
            </mask>
          </defs>
          <g mask="url(#splash-play-cut)">
            <path d="M 164.5 544.0 A 64.0 64.0 0 0 1 164.5 480.0 L 310.5 227.0 A 64.0 64.0 0 0 1 366.0 195.0 L 639.6 195.0 A 22.0 22.0 0 0 1 658.6 228.0 L 339.4 781.0 A 22.0 22.0 0 0 1 301.3 781.0 Z" fill="url(#splash-ti-l)" />
            <path d="M 684.6 243.0 A 22.0 22.0 0 0 1 722.7 243.0 L 859.5 480.0 A 64.0 64.0 0 0 1 859.5 544.0 L 713.5 797.0 A 64.0 64.0 0 0 1 658.0 829.0 L 384.4 829.0 A 22.0 22.0 0 0 1 365.4 796.0 Z" fill="url(#splash-ti-r)" />
            <path d="M 164.5 544.0 A 64.0 64.0 0 0 1 164.5 480.0 L 310.5 227.0 A 64.0 64.0 0 0 1 366.0 195.0 L 639.6 195.0 A 22.0 22.0 0 0 1 658.6 228.0 L 339.4 781.0 A 22.0 22.0 0 0 1 301.3 781.0 Z" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="2.5" />
            <path d="M 684.6 243.0 A 22.0 22.0 0 0 1 722.7 243.0 L 859.5 480.0 A 64.0 64.0 0 0 1 859.5 544.0 L 713.5 797.0 A 64.0 64.0 0 0 1 658.0 829.0 L 384.4 829.0 A 22.0 22.0 0 0 1 365.4 796.0 Z" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.5" />
          </g>
        </svg>
      </div>
      <div
        class="progress-track"
        id="progress-track"
        role="progressbar"
        aria-label="启动进度"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="0">
        <div class="progress-fill" id="progress-fill"></div>
      </div>
    </div>
  </div>
  <script>
    (function () {
      var fillEl = document.getElementById('progress-fill')
      var trackEl = document.getElementById('progress-track')
      window.__updateSplash = function (progress) {
        if (!progress) return
        var value = Number(progress.percent)
        if (!isFinite(value)) return
        value = Math.max(0, Math.min(100, value))
        fillEl.style.width = value + '%'
        trackEl.setAttribute('aria-valuenow', String(Math.round(value)))
      }
      window.__splashLeave = function () {
        document.body.classList.add('is-leaving')
      }
    })()
  </script>
</body>
</html>
`

export default class SplashView {
  private view: WebContentsView
  private window: BrowserWindow | null = null
  private loaded = false
  private disposed = false
  private removing = false
  private progressPercent = 0
  private completedAt = 0
  private closingTimer: NodeJS.Timeout | null = null

  constructor() {
    this.view = new WebContentsView({
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        devTools: false
      }
    })
    this.view.setBackgroundColor(DEFAULT_BG)
    this.view.webContents.once('did-finish-load', () => {
      this.loaded = true
      this.pushProgress()
    })
  }

  /** 挂到主窗口内容区最上层，铺满主窗口并跟随尺寸变化 */
  public attach(win: BrowserWindow): void {
    this.window = win
    win.contentView.addChildView(this.view)
    this.syncBounds()
    win.on('resize', this.onWindowResize)
    win.once('show', this.onWindowResize)
    win.on('enter-full-screen', this.onWindowResize)
    win.on('leave-full-screen', this.onWindowResize)
    win.on('closed', this.onWindowClosed)
  }

  /** 加载内联欢迎页，完成加载时返回 true；失败或超时返回 false */
  public load(): Promise<boolean> {
    return new Promise(resolve => {
      let settled = false
      let timer: NodeJS.Timeout | null = null
      const finish = (ok: boolean): void => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        resolve(ok)
      }
      this.view.webContents.once('did-finish-load', () => finish(true))
      this.view.webContents.once('did-fail-load', (_event, code, description) => {
        logger.warn(`[Splash] 欢迎页加载失败: ${code} ${description}`)
        finish(false)
      })
      this.view.webContents.once('destroyed', () => finish(false))
      timer = setTimeout(() => finish(this.loaded), LOAD_FALLBACK_MS)
      void this.view.webContents
        .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(SPLASH_HTML)}`)
        .catch(error => {
          logger.warn('[Splash] 欢迎页加载异常', error)
          finish(false)
        })
    })
  }

  public update(progress: StartupProgress): void {
    if (this.disposed) return
    const percent = Math.min(100, Math.max(this.progressPercent, progress.percent))
    if (percent <= this.progressPercent) return
    this.progressPercent = percent
    if (percent >= 100) this.completedAt = Date.now()
    this.pushProgress()
  }

  /** 确保进度条走满后再淡出并从主窗口移除欢迎层 */
  public finishAndRemove(): void {
    if (this.disposed || this.removing) return
    this.removing = true
    if (this.progressPercent < 100) {
      this.progressPercent = 100
      this.completedAt = Date.now()
      this.pushProgress()
    }
    const elapsed = this.completedAt ? Date.now() - this.completedAt : 0
    const remaining = Math.max(0, BAR_COMPLETE_MS - elapsed)
    const startLeave = (): void => {
      if (this.disposed) return
      if (!this.view.webContents.isDestroyed()) {
        void this.view.webContents.executeJavaScript('window.__splashLeave && window.__splashLeave()').catch(() => {})
      }
      this.closingTimer = setTimeout(() => {
        this.closingTimer = null
        this.destroy()
      }, FADE_OUT_MS)
    }
    if (this.closingTimer) clearTimeout(this.closingTimer)
    if (remaining > 0) {
      this.closingTimer = setTimeout(startLeave, remaining)
    } else {
      startLeave()
    }
  }

  public destroy(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.closingTimer) {
      clearTimeout(this.closingTimer)
      this.closingTimer = null
    }
    this.detachWindow()
    const win = this.window
    this.window = null
    if (win && !win.isDestroyed()) {
      try {
        win.contentView.removeChildView(this.view)
      } catch {
        // 窗口销毁过程中可能已自动移除
      }
    }
    if (!this.view.webContents.isDestroyed()) {
      try {
        this.view.webContents.close()
      } catch {
        // 忽略关闭过程中的异常
      }
    }
  }

  private onWindowResize = (): void => {
    this.syncBounds()
  }

  private onWindowClosed = (): void => {
    this.destroy()
  }

  private syncBounds(): void {
    const win = this.window
    if (!win || win.isDestroyed() || this.disposed) return
    const [width, height] = win.getContentSize()
    if (width <= 0 || height <= 0) return
    this.view.setBounds({ x: 0, y: 0, width, height })
  }

  private detachWindow(): void {
    const win = this.window
    if (!win || win.isDestroyed()) return
    win.removeListener('resize', this.onWindowResize)
    win.removeListener('show', this.onWindowResize)
    win.removeListener('enter-full-screen', this.onWindowResize)
    win.removeListener('leave-full-screen', this.onWindowResize)
    win.removeListener('closed', this.onWindowClosed)
  }

  private pushProgress(): void {
    if (this.disposed || !this.loaded || this.view.webContents.isDestroyed()) return
    const payload = JSON.stringify({ percent: this.progressPercent })
    void this.view.webContents
      .executeJavaScript(`window.__updateSplash && window.__updateSplash(${payload})`)
      .catch(() => {})
  }
}
