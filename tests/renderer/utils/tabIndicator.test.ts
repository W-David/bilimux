import { computePillRect, computeStretchKeyframes, TAB_INDICATOR_WIDTH } from '@renderer/utils/tabIndicator'
import { describe, expect, it } from 'vitest'

describe('tabIndicator', () => {
  it('centers the resting pill for both narrow and wide tabs', () => {
    expect(computePillRect(0, 84)).toEqual({ left: 32, width: TAB_INDICATOR_WIDTH })
    expect(computePillRect(252, 112)).toEqual({ left: 298, width: TAB_INDICATOR_WIDTH })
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
})
