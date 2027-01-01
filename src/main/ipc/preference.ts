import { clampConcurrent, clampDownloadTaskCount, clampDownloadThreads } from '@shared/concurrent'
import { clampDownloadCodec, clampDownloadQn } from '@shared/download'
import type { UserStore } from '@shared/types'
import fs from 'node:fs/promises'
import type Application from '../Application'
import { getEngineBinPath } from '../utils'
import logger from '../core/Logger'

const PREFERENCE_KEYS = [
  'user-info',
  'convert-config',
  'download-config',
  'open-at-login',
  'auto-hide-window',
  'bind-close-to-hide',
  'ignore-invalid-videos',
  'auto-select-episodes',
  'log-level'
] as const

function mergePreference(app: Application, incoming: UserStore): Required<UserStore> {
  const current = app.configManager.getStore()
  const engineBinPath = getEngineBinPath(app.context.platform)
  const convertIncoming = incoming['convert-config']
  const downloadIncoming = incoming['download-config']

  return {
    'user-info':
      'user-info' in incoming && incoming['user-info'] !== undefined
        ? incoming['user-info']
        : (current['user-info'] ?? null),
    'convert-config': {
      ...current['convert-config'],
      ...(convertIncoming ?? {}),
      gpacBinPath: engineBinPath,
      concurrent: clampConcurrent(convertIncoming?.concurrent ?? current['convert-config'].concurrent)
    },
    'download-config': {
      ...current['download-config'],
      ...(downloadIncoming ?? {}),
      concurrent: clampDownloadTaskCount(downloadIncoming?.concurrent ?? current['download-config'].concurrent ?? 4),
      concurrentThreads: clampDownloadThreads(
        downloadIncoming?.concurrentThreads ?? current['download-config'].concurrentThreads ?? 4
      ),
      qn: clampDownloadQn(downloadIncoming?.qn ?? current['download-config'].qn),
      codec: clampDownloadCodec(downloadIncoming?.codec ?? current['download-config'].codec)
    },
    'open-at-login': incoming['open-at-login'] ?? current['open-at-login'],
    'auto-hide-window': incoming['auto-hide-window'] ?? current['auto-hide-window'],
    'bind-close-to-hide': incoming['bind-close-to-hide'] ?? current['bind-close-to-hide'],
    'ignore-invalid-videos': incoming['ignore-invalid-videos'] ?? current['ignore-invalid-videos'] ?? true,
    'auto-select-episodes': incoming['auto-select-episodes'] ?? current['auto-select-episodes'] ?? true,
    'log-level': incoming['log-level'] ?? current['log-level']
  }
}

export function registerPreferenceIpc(app: Application): void {
  app.ipcManager.mainIpc.on('save-preference', (_, config) => {
    const merged = mergePreference(app, config)
    for (const key of PREFERENCE_KEYS) {
      app.configManager.store.set(key, merged[key])
    }
    app.windowManager.sendCommandToAll('fetch-preference')
    logger.debug('preference saved')
  })

  app.ipcManager.mainIpc.on('reset-preference', () => {
    // 重置设置与登录状态相互独立：保留登录用户信息，不动 Cookie / refresh token
    const userInfo = app.configManager.store.get('user-info') ?? null
    app.configManager.store.clear()
    if (userInfo) {
      app.configManager.store.set('user-info', userInfo)
    }
    app.requestService.clear()
    app.windowManager.sendCommandToAll('fetch-preference')
    logger.debug('preference reseted (login preserved)')
  })

  app.ipcManager.mainIpc.handle('get-preference', async () => {
    return app.configManager.store.store
  })

  app.ipcManager.mainIpc.handle('persist-cookie', async (_, refreshToken?: string) => {
    await app.httpClient.saveCookieJar()
    await app.cookieSession.saveRefreshToken(refreshToken)
    app.requestService.clear()
  })

  app.ipcManager.mainIpc.handle('auth:ensure', () => {
    return app.cookieSession.ensure()
  })

  app.ipcManager.mainIpc.handle('get-cookie', async () => {
    return app.httpClient.getCookieKey('bili_jct')
  })

  app.ipcManager.mainIpc.handle('auth:credential-file', async () => {
    const filePath = app.httpClient.getCookieFilePath()
    try {
      const stat = await fs.stat(filePath)
      return { exists: stat.isFile(), path: filePath }
    } catch {
      return { exists: false, path: filePath }
    }
  })

  app.ipcManager.mainIpc.handle('logout', async () => {
    await app.cookieSession.clearRefreshToken()
    const result = await app.httpClient.logout()
    app.requestService.clear()
    return result
  })
}
