import { DEFAULT_THEME_ID, type ThemeId } from '@shared/theme'

/**
 * 将指定主题应用到根节点；未接入设置页前默认使用钛霜曜石，后续可直接传入持久化主题 ID
 */
export function applyTheme(themeId: ThemeId = DEFAULT_THEME_ID): void {
  const root = document.documentElement
  root.classList.add('dark')
  root.dataset.theme = themeId
}
