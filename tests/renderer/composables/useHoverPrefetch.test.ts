import { HOVER_PREFETCH_DELAY_MS, useHoverPrefetch } from '@renderer/composables/useHoverPrefetch'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'

const mouseEnter = { pointerType: 'mouse' } as PointerEvent
const mouseDown = { pointerType: 'mouse', button: 0 } as PointerEvent
const touchEnter = { pointerType: 'touch' } as PointerEvent

afterEach(() => {
  vi.useRealTimers()
})

describe('useHoverPrefetch', () => {
  it('停留达到阈值才触发，提前离开会取消', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const { handlers } = useHoverPrefetch(prefetch, { delay: HOVER_PREFETCH_DELAY_MS })

    handlers.onPointerenter(mouseEnter)
    vi.advanceTimersByTime(HOVER_PREFETCH_DELAY_MS - 1)
    expect(prefetch).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(prefetch).toHaveBeenCalledTimes(1)

    handlers.onPointerleave()
    handlers.onPointerenter(mouseEnter)
    vi.advanceTimersByTime(100)
    handlers.onPointerleave()
    vi.advanceTimersByTime(500)
    expect(prefetch).toHaveBeenCalledTimes(1)
  })

  it('同一悬停周期只触发一次，离开后再进入可重新触发', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const { handlers } = useHoverPrefetch(prefetch, { delay: 100 })

    handlers.onPointerenter(mouseEnter)
    vi.advanceTimersByTime(100)
    handlers.onPointerdown(mouseDown)
    handlers.onFocus()
    vi.advanceTimersByTime(300)
    expect(prefetch).toHaveBeenCalledTimes(1)

    handlers.onPointerleave()
    handlers.onPointerenter(mouseEnter)
    vi.advanceTimersByTime(100)
    expect(prefetch).toHaveBeenCalledTimes(2)
  })

  it('按下鼠标立即提升触发，不受停留延迟影响', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const { handlers } = useHoverPrefetch(prefetch, { delay: 150 })

    handlers.onPointerdown(mouseDown)
    expect(prefetch).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(500)
    expect(prefetch).toHaveBeenCalledTimes(1)
  })

  it('触摸指针不触发预加载', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const { handlers } = useHoverPrefetch(prefetch, { delay: 100 })

    handlers.onPointerenter(touchEnter)
    handlers.onPointerdown({ pointerType: 'touch', button: 0 } as PointerEvent)
    vi.advanceTimersByTime(500)
    expect(prefetch).not.toHaveBeenCalled()
  })

  it('键盘聚焦同样会触发，失焦会取消', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const { handlers } = useHoverPrefetch(prefetch, { delay: 100 })

    handlers.onFocus()
    vi.advanceTimersByTime(100)
    expect(prefetch).toHaveBeenCalledTimes(1)

    handlers.onBlur()
    handlers.onFocus()
    handlers.onBlur()
    vi.advanceTimersByTime(300)
    expect(prefetch).toHaveBeenCalledTimes(1)
  })

  it('异步预加载失败时静默处理', async () => {
    vi.useFakeTimers()
    const prefetch = vi.fn().mockRejectedValue(new Error('network'))
    const { handlers } = useHoverPrefetch(prefetch, { delay: 100 })

    expect(() => handlers.onPointerdown(mouseDown)).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()
  })

  it('作用域销毁时取消尚未触发的计时器', () => {
    vi.useFakeTimers()
    const prefetch = vi.fn()
    const scope = effectScope()
    let handlers: ReturnType<typeof useHoverPrefetch>['handlers'] | null = null
    scope.run(() => {
      handlers = useHoverPrefetch(prefetch, { delay: 100 }).handlers
    })
    handlers?.onPointerenter(mouseEnter)
    scope.stop()
    vi.advanceTimersByTime(500)
    expect(prefetch).not.toHaveBeenCalled()
  })
})
