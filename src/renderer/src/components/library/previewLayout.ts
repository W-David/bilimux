/** 番剧/影视分集骨架最多展示的占位行数 */
export const SEASON_SKELETON_ROWS = 6
/** UGC 多 P 视频分集骨架最多展示的占位行数 */
export const MAX_UGC_SKELETON_ROWS = 8

export type PreviewLayoutInput = {
  isSeason: boolean
  /** 列表接口声明的总分 P 数（UGC）或总集数（番剧），未知时为 0/undefined */
  declaredCount?: number
  /** 已加载到 store 的页/集数量 */
  loadedCount?: number
}

export type PreviewLayout = {
  expectedCount: number
  isMultiPart: boolean
  /** 是否展示“分集”区域；单 P 的 UGC 不展示 */
  showEpisodes: boolean
  episodeSkeletonCount: number
}

function positiveInt(value?: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0
}

/**
 * 根据视频类型、列表声明数量与已加载数量，决定预览面板的布局形态。
 * 骨架屏与真实 UI 必须共用这份判定，避免加载完成后区块忽然出现/消失。
 */
export function resolvePreviewLayout(input: PreviewLayoutInput): PreviewLayout {
  const loaded = positiveInt(input.loadedCount)
  const declared = positiveInt(input.declaredCount)

  if (input.isSeason) {
    const expected = loaded || declared
    const isMultiPart = expected > 1
    const rows = expected > 0 ? Math.min(SEASON_SKELETON_ROWS, expected) : SEASON_SKELETON_ROWS
    return {
      expectedCount: expected || 1,
      isMultiPart,
      showEpisodes: true,
      episodeSkeletonCount: rows
    }
  }

  const expected = loaded || declared || 1
  const isMultiPart = expected > 1
  return {
    expectedCount: expected,
    isMultiPart,
    showEpisodes: isMultiPart,
    episodeSkeletonCount: isMultiPart ? Math.min(MAX_UGC_SKELETON_ROWS, expected) : 0
  }
}
