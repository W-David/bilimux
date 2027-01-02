/**
 * 判断当前平台是否使用 macOS 原生单色模板托盘图标（由系统按浅/深菜单栏自动反色）
 */
export function isMacTrayTemplate(platform: NodeJS.Platform): boolean {
  return platform === 'darwin'
}

/**
 * 按平台与系统深浅色模式解析托盘图标文件名（位于 resources/ 目录下）
 */
export function resolveTrayIconFileName(platform: NodeJS.Platform, shouldUseDarkColors: boolean): string {
  if (isMacTrayTemplate(platform)) {
    return 'trayTemplate.png'
  }
  return shouldUseDarkColors ? 'tray-light.png' : 'tray-dark.png'
}
