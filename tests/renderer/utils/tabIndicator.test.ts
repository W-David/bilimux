import {
  computePillRect,
  computeStretchKeyframes,
  SIDEBAR_INDICATOR_HEIGHT,
  SIDEBAR_INDICATOR_MAX_STRETCH,
  TAB_INDICATOR_WIDTH
} from '@renderer/utils/tabIndicator'
import { describe, expect, it } from 'vitest'

describe('tabIndicator', () => {
  it('centers the resting pill for both narrow and wide tabs', () => {
    expect(computePillRect(0, 84)).toEqual({ left: 32, width: TAB_INDICATOR_WIDTH })
    expect(computePillRect(252, 112)).toEqual({ left: 298, width: TAB_INDICATOR_WIDTH })
    expect(computePillRect(60, 54, SIDEBAR_INDICATOR_HEIGHT)).toEqual({ left: 75, width: 24 })
  })

  it('stretches smoothly inside bounds when moving right', () => {
    const from = { left: 32, width: 20 }
    const to = { left: 298, width: 20 }
    const [start, mid, end] = computeStretchKeyframes(from, to)

    expect(start).toEqual({ left: 32, width: 20, offset: 0 })
    expect(end).toEqual({ left: 298, width: 20, offset: 1 })
    expect(mid.offset).toBe(0.42)
    expect(mid.width).toBeGreaterThan(to.width)
    expect(mid.left).toBeGreaterThanOrEqual(from.left)
    expect(mid.left + mid.width).toBeLessThanOrEqual(to.left + to.width)
  })

  it('produces mirror-symmetric keyframes when moving left', () => {
    const left = { left: 32, width: 20 }
    const right = { left: 298, width: 20 }
    const [, midRight] = computeStretchKeyframes(left, right)
    const [startLeft, midLeft, endLeft] = computeStretchKeyframes(right, left)

    expect(startLeft).toEqual({ left: 298, width: 20, offset: 0 })
    expect(endLeft).toEqual({ left: 32, width: 20, offset: 1 })
    expect(midLeft.width).toBeCloseTo(midRight.width, 6)
    expect(midLeft.left).toBeGreaterThanOrEqual(left.left)
    expect(midLeft.left + midLeft.width).toBeLessThanOrEqual(right.left + right.width)
    // Start-edge travel distance mirrors identically from left-to-right and right-to-left
    expect(midRight.left - left.left).toBeCloseTo(right.left + right.width - (midLeft.left + midLeft.width), 6)
  })

  it('stays stationary when origin and destination match', () => {
    const rect = { left: 120, width: 20 }
    const [, mid] = computeStretchKeyframes(rect, rect)
    expect(mid).toEqual({ left: 120, width: 20, offset: 0.42 })
  })

  it('stays bounded when interrupted mid-flight with a stretched origin', () => {
    const midFlight = { left: 90, width: 120 }
    const target = { left: 298, width: 20 }
    const [, mid, end] = computeStretchKeyframes(midFlight, target)

    expect(mid.width).toBeGreaterThanOrEqual(target.width)
    expect(mid.left).toBeGreaterThanOrEqual(90)
    expect(mid.left + mid.width).toBeLessThanOrEqual(318)
    expect(end).toEqual({ left: 298, width: 20, offset: 1 })
  })

  it('caps long-distance stretch with maxStretch symmetrically in both directions', () => {
    const top = { left: 80, width: 20 }
    const bottom = { left: 930, width: 20 }
    const [startDown, midDown, endDown] = computeStretchKeyframes(top, bottom, SIDEBAR_INDICATOR_MAX_STRETCH)
    const [startUp, midUp, endUp] = computeStretchKeyframes(bottom, top, SIDEBAR_INDICATOR_MAX_STRETCH)

    expect(startDown).toEqual({ left: 80, width: 20, offset: 0 })
    expect(endDown).toEqual({ left: 930, width: 20, offset: 1 })
    expect(midDown.width).toBe(SIDEBAR_INDICATOR_MAX_STRETCH)
    expect(midDown.left).toBeGreaterThanOrEqual(top.left)
    expect(midDown.left + midDown.width).toBeLessThanOrEqual(bottom.left + bottom.width)

    expect(startUp).toEqual({ left: 930, width: 20, offset: 0 })
    expect(endUp).toEqual({ left: 80, width: 20, offset: 1 })
    expect(midUp.width).toBe(SIDEBAR_INDICATOR_MAX_STRETCH)
    expect(midDown.left - top.left).toBeCloseTo(bottom.left + bottom.width - (midUp.left + midUp.width), 6)
  })

  it('matches uncapped keyframes when distance stays within maxStretch', () => {
    const from = { left: 80, width: 20 }
    const to = { left: 140, width: 20 }
    expect(computeStretchKeyframes(from, to, SIDEBAR_INDICATOR_MAX_STRETCH)).toEqual(computeStretchKeyframes(from, to))
  })

  it('stays bounded when interrupted mid-flight under maxStretch', () => {
    const midFlight = { left: 300, width: 96 }
    const target = { left: 80, width: 20 }
    const [, mid, end] = computeStretchKeyframes(midFlight, target, SIDEBAR_INDICATOR_MAX_STRETCH)

    expect(mid.width).toBeLessThanOrEqual(SIDEBAR_INDICATOR_MAX_STRETCH)
    expect(mid.width).toBeGreaterThanOrEqual(target.width)
    expect(mid.left).toBeGreaterThanOrEqual(target.left)
    expect(mid.left + mid.width).toBeLessThanOrEqual(midFlight.left + midFlight.width)
    expect(end).toEqual({ left: 80, width: 20, offset: 1 })
  })
})
