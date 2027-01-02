export const TAB_INDICATOR_WIDTH = 20
export const SIDEBAR_INDICATOR_HEIGHT = 24
export const SIDEBAR_INDICATOR_MAX_STRETCH = 96
export const TAB_INDICATOR_DURATION_MS = 300
export const TAB_INDICATOR_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

export interface IndicatorRect {
  left: number
  width: number
}

export interface IndicatorKeyframe extends IndicatorRect {
  offset: number
}

/**
 * 计算悬浮短胶囊引导条在目标标签内的居中位置与宽度
 */
export function computePillRect(tabLeft: number, tabWidth: number, pillWidth = TAB_INDICATOR_WIDTH): IndicatorRect {
  return {
    left: tabLeft + (tabWidth - pillWidth) / 2,
    width: pillWidth
  }
}

/**
 * 生成左右/上下镜像对称的两段式伸展关键帧：中段铺向目标，随后收回到居中短条；
 * 传入 maxStretch 时限制长距离跳转（如侧边栏顶部到「设置」）的最大拉伸长度。
 */
export function computeStretchKeyframes(
  from: IndicatorRect,
  to: IndicatorRect,
  maxStretch = Number.POSITIVE_INFINITY
): [IndicatorKeyframe, IndicatorKeyframe, IndicatorKeyframe] {
  const goingRight = to.left >= from.left
  const fromRight = from.left + from.width
  const toRight = to.left + to.width
  const minEdge = Math.min(from.left, to.left)
  const maxEdge = Math.max(fromRight, toRight)
  const span = maxEdge - minEdge
  const rawStretch = Math.max(to.width, from.width + (span - to.width) * 0.58)
  const cap = Math.max(to.width, maxStretch)
  const midWidth = Math.max(to.width, Math.min(rawStretch, cap, Math.max(to.width, span)))
  let rawMidLeft: number
  if (rawStretch > cap) {
    const fromCenter = from.left + from.width / 2
    const toCenter = to.left + to.width / 2
    const midCenter = fromCenter + (toCenter - fromCenter) * 0.45
    rawMidLeft = midCenter - midWidth / 2
  } else {
    rawMidLeft = goingRight
      ? from.left + (to.left - from.left) * 0.16
      : fromRight - (fromRight - toRight) * 0.16 - midWidth
  }
  const midLeft = Math.max(minEdge, Math.min(rawMidLeft, maxEdge - midWidth))

  return [
    { left: from.left, width: from.width, offset: 0 },
    { left: midLeft, width: midWidth, offset: 0.42 },
    { left: to.left, width: to.width, offset: 1 }
  ]
}
