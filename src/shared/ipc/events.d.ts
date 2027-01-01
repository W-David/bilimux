import { OpenDialogOptions } from 'electron'
import type { ProgressInfo, UpdateCheckResult, UpdateInfo } from 'electron-updater'
import type { Cookie } from 'tough-cookie'
import type { DownloadQn, DownloadQualitiesQuery } from '../download'
import type { StartupProgress } from '../startup'
import type {
  BiliResponseType,
  ComposEventMap,
  ConvertHistoryRecord,
  ConvertPrescanResult,
  DownloadEventMap,
  DownloadHistoryRecord,
  DownloadTaskKey,
  DownloadVideoTask,
  HistoryCacheStats,
  ImageCacheStats,
  RequestCacheStats,
  UserStore
} from '../types'

type BiliHttpGetOptions = {
  searchParams?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
  /** 跳过请求层缓存，强制重新请求并回写缓存 */
  noCache?: boolean
}

//主进程 handle IPC 事件
type IpcMainHandleEvents = {
  'get-preference': () => UserStore
  'get-app-version': () => string
  'open-file-dialog': (options: OpenDialogOptions) => string
  'open-path': (path: string) => string
  'open-folder': (path: string) => string
  'open-log-file': () => string
  'clear-log-file': () => boolean
  'image-cache:stats': () => ImageCacheStats
  'image-cache:clear': () => void
  'request-cache:stats': () => RequestCacheStats
  'request-cache:clear': () => void
  'convert:run': (bvid?: string) => void
  'convert:prescan': () => ConvertPrescanResult
  'check-for-update': () => UpdateCheckResult | null
  'download-update': () => string[]
  'quit-and-install': () => void
  'check-engine': () => boolean
  'get-cookie': () => Cookie | undefined
  'auth:credential-file': () => { exists: boolean; path: string }
  logout: () => void
  'convert:history:list': () => ConvertHistoryRecord[]
  'convert:history:stats': () => HistoryCacheStats
  'convert:history:remove': (bvid: string, deleteFile?: boolean) => void
  'convert:history:clear': () => void
  'download:video': (task: DownloadVideoTask) => void
  'download:qualities': (query: DownloadQualitiesQuery) => DownloadQn[]
  'download:pause': (key: DownloadTaskKey) => void
  'download:resume': (key: DownloadTaskKey) => void
  'download:cancel': (key: DownloadTaskKey) => void
  'download:history:list': (bvids?: string[]) => DownloadHistoryRecord[]
  'download:history:stats': () => HistoryCacheStats
  'download:history:get': (key: DownloadTaskKey) => DownloadHistoryRecord | null
  'download:history:remove': (key: DownloadTaskKey, deleteFile?: boolean) => void
  'download:history:clear': () => void
  'persist-cookie': (refreshToken?: string) => void
  'auth:ensure': () => { ok: boolean; message?: string }
  'http-get': (url: string, options?: BiliHttpGetOptions) => BiliResponseType
}

// 主进程 listen IPC 事件
type IpcMainListenEvents = {
  'save-preference': [UserStore]
  'reset-preference': []
  'startup:report': [StartupProgress]
  'startup:ready': []
}

// 渲染进程 listen IPC 事件
type IpcRendererEvents = ComposEventMap &
  DownloadEventMap & {
    'fetch-preference': []
    'update:available': [UpdateInfo]
    'update:manual-download': [UpdateInfo]
    'update:not-available': []
    'update:error': [string]
    'update:progress': [ProgressInfo]
    'update:downloaded': []
    'convert:prescan:done': [ConvertPrescanResult]
  }

// 支持泛型函数的 RendererEmitterInvokeFn 类型
type RendererEmitterInvokeFn<T extends keyof IpcMainHandleEvents> = IpcMainHandleEvents[T] extends (
  ...args: infer A
) => infer R
  ? (...args: A) => Promise<R>
  : never

type RendererEmitterSendFn<T extends keyof IpcMainListenEvents> = (...args: IpcMainListenEvents[T]) => void

type RendererHandlerFn<T extends keyof IpcRendererEvents> = (
  listener: (...args: IpcRendererEvents[T]) => void
) => () => void

type IpcMainEvents = IpcMainHandleEvents | IpcMainListenEvents

export type {
  BiliHttpGetOptions,
  Cookie,
  IpcMainEvents,
  IpcMainHandleEvents,
  IpcMainListenEvents,
  IpcRendererEvents,
  RendererEmitterInvokeFn,
  RendererEmitterSendFn,
  RendererHandlerFn
}
