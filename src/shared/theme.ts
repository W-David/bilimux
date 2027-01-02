export const THEME_IDS = ['titanium', 'steel', 'amber', 'sage', 'indigo'] as const

export type ThemeId = (typeof THEME_IDS)[number]

export const DEFAULT_THEME_ID: ThemeId = 'titanium'

export interface ThemePreset {
  id: ThemeId
  name: string
  description: string
  background: string
  sidebar: string
  primary: string
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'titanium',
    name: '钛霜曜石',
    description: '零彩色干扰的极简工业风，让视频封面成为视觉焦点',
    background: '#161618',
    sidebar: '#111113',
    primary: '#e4e6eb'
  },
  {
    id: 'steel',
    name: '雾钢蓝',
    description: '专业桌面工具的冷调克制蓝，层级清晰、久看不腻',
    background: '#16181c',
    sidebar: '#101215',
    primary: '#6ea8dc'
  },
  {
    id: 'amber',
    name: '琥珀石墨',
    description: 'Leica 器具与暗房暖调，深暖炭黑配哑光琥珀金',
    background: '#181715',
    sidebar: '#121110',
    primary: '#d99b43'
  },
  {
    id: 'sage',
    name: '霜青玉',
    description: '冷静低饱和矿物松绿，护眼沉静、辨识度独特',
    background: '#161a19',
    sidebar: '#101312',
    primary: '#58b99a'
  },
  {
    id: 'indigo',
    name: '暮靛灰',
    description: '收敛低饱和冷靛紫，兼具现代感与品牌辨识度',
    background: '#17171c',
    sidebar: '#111115',
    primary: '#8b95e8'
  }
]

const THEME_ID_SET = new Set<string>(THEME_IDS)
const THEME_PRESET_MAP = new Map<ThemeId, ThemePreset>(THEME_PRESETS.map(preset => [preset.id, preset]))

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_ID_SET.has(value)
}

export function resolveThemeId(value: unknown): ThemeId {
  return isThemeId(value) ? value : DEFAULT_THEME_ID
}

export function getThemePreset(id: ThemeId = DEFAULT_THEME_ID): ThemePreset {
  return THEME_PRESET_MAP.get(id) ?? THEME_PRESETS[0]
}
