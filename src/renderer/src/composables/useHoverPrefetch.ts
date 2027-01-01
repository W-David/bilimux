import { getCurrentScope, onScopeDispose } from 'vue'

/** 悬停意图触发预加载前的停留阈值（毫秒） */
export const HOVER_PREFETCH_DELAY_MS = 150

type HoverPrefetchOptions = {
  delay?: number
}

export type HoverPrefetchHandlers = {
  onPointerenter: (event: PointerEvent) => void
  onPointerleave: () => void
  onPointerdown: (event: PointerEvent) => void
  onFocus: () => void
  onBlur: () => void
}

/**
 * 悬停意图预加载：
 * - pointerenter / focus 后停留 delay 毫秒才触发，避免扫过列表时浪费请求
 * - pointerleave / blur 只取消尚未触发的计时器，已经发出的预取继续完成以预热缓存
 * - pointerdown 立即提升触发，避免「悬停很快点击」时落在延迟窗口内导致点击仍冷启动
 * - 触摸操作不触发悬停预加载，避免移动端/触屏浪费流量
 */
export function useHoverPrefetch(
  prefetch: () => void | Promise<void>,
  options?: HoverPrefetchOptions
): { handlers: HoverPrefetchHandlers } {
  const delay = Math.max(0, options?.delay ?? HOVER_PREFETCH_DELAY_MS)
  let timer: ReturnType<typeof setTimeout> | null = null
  let triggered = false

  const cancel = (): void => {
    if (!timer) return
    clearTimeout(timer)
    timer = null
  }

  const run = (): void => {
    cancel()
    if (triggered) return
    triggered = true
    try {
      void Promise.resolve(prefetch()).catch(() => {})
    } catch {
      // 预加载是尽力而为，失败静默，正式点击时会走正常加载与错误提示
    }
  }

  const schedule = (): void => {
    if (triggered || timer) return
    timer = setTimeout(() => {
      timer = null
      run()
    }, delay)
  }

  const handlers: HoverPrefetchHandlers = {
    onPointerenter: event => {
      if (event.pointerType === 'touch') return
      schedule()
    },
    onPointerleave: () => {
      cancel()
      // 离开后允许再次进入时重新检查缓存/重试失败项
      triggered = false
    },
    onPointerdown: event => {
      if (event.pointerType === 'touch' || (event.button !== undefined && event.button !== 0)) return
      run()
    },
    onFocus: () => {
      schedule()
    },
    onBlur: () => {
      cancel()
      triggered = false
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(cancel)
  }

  return { handlers }
}
