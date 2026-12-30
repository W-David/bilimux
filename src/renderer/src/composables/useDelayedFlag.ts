import { ref, type Ref } from 'vue'

export type DelayedFlag = {
  visible: Ref<boolean>
  start: () => void
  stop: () => void
  dispose: () => void
}

/**
 * 延迟显示开关：start 后经过 delayMs 才将 visible 置为 true，stop/dispose 清零并取消。
 */
export function useDelayedFlag(delayMs: number): DelayedFlag {
  const visible = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null

  const clearTimer = (): void => {
    if (!timer) return
    clearTimeout(timer)
    timer = null
  }

  const start = (): void => {
    visible.value = false
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      visible.value = true
    }, delayMs)
  }

  const stop = (): void => {
    visible.value = false
    clearTimer()
  }

  return { visible, start, stop, dispose: stop }
}
