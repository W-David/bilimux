import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDelayedFlag } from '@renderer/composables/useDelayedFlag'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useDelayedFlag', () => {
  it('start 后经过延迟时间才显示，stop 立即复位', () => {
    const flag = useDelayedFlag(50)
    flag.start()
    expect(flag.visible.value).toBe(false)
    vi.advanceTimersByTime(49)
    expect(flag.visible.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(flag.visible.value).toBe(true)
    flag.stop()
    expect(flag.visible.value).toBe(false)
  })

  it('重复 start 会重新计时并保持隐藏', () => {
    const flag = useDelayedFlag(50)
    flag.start()
    vi.advanceTimersByTime(30)
    flag.start()
    vi.advanceTimersByTime(49)
    expect(flag.visible.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(flag.visible.value).toBe(true)
  })

  it('dispose 取消未触发的定时器', () => {
    const flag = useDelayedFlag(50)
    flag.start()
    flag.dispose()
    vi.advanceTimersByTime(100)
    expect(flag.visible.value).toBe(false)
  })
})
