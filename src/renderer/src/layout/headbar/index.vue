<template>
  <div
    class="titlebar-end-pad draggable flex h-headbar shrink-0 items-stretch border-b border-border bg-background pl-5">
    <div class="flex h-full shrink-0 items-center pr-3.5">
      <img
        src="@renderer/assets/bilimux.svg"
        alt=""
        aria-hidden="true"
        class="size-7 pointer-events-none select-none" />
    </div>
    <span
      class="my-auto h-4 w-px shrink-0 bg-border"
      aria-hidden="true" />
    <div
      v-if="tabs.length"
      ref="trackRef"
      class="relative ml-1.5 flex h-full items-stretch">
      <HeadbarItem
        v-for="item in tabs"
        :key="String(item.name)"
        :to="String(item.name)"
        :badge-count="String(item.name) === 'finished-cache' ? convertStore.pendingCount : 0" />
      <span
        ref="indicatorRef"
        aria-hidden="true"
        class="pointer-events-none absolute bottom-2 h-[2.5px] rounded-full bg-primary transition-opacity duration-150"
        :class="indicatorReady ? 'opacity-100' : 'opacity-0'"
        :style="indicatorStyle" />
    </div>
    <div
      v-else-if="sectionLabel"
      class="flex h-full items-center pl-4 text-[15px] font-semibold text-foreground">
      {{ sectionLabel }}
    </div>
    <div
      v-if="isTasks || isFinished"
      class="no-drag ml-auto flex h-full items-center gap-2">
      <label
        v-if="isFinished"
        class="relative flex items-center">
        <SearchIcon
          class="pointer-events-none absolute left-2.5 size-3.5 text-faint"
          aria-hidden="true" />
        <input
          v-model="finishedStore.searchQuery"
          type="search"
          placeholder="搜索标题、UP主、分集…"
          class="h-8 w-48 rounded-lg border border-border bg-card pl-8 pr-7 text-xs text-foreground placeholder:text-faint transition-colors focus:border-white/15 focus:outline-none lg:w-56" />
        <button
          v-if="finishedStore.searchQuery"
          type="button"
          aria-label="清空搜索"
          class="absolute right-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded text-faint transition-colors hover:bg-white/6 hover:text-foreground"
          @click="finishedStore.clearSearch()">
          <XIcon class="size-3" />
        </button>
      </label>
      <OpenDirectoryMenu />
    </div>
  </div>
</template>

<script setup lang="ts">
import { Search as SearchIcon, X as XIcon } from '@lucide/vue'
import { getChildTabs, sectionRecord } from '@renderer/router/utils'
import { useConvertStore } from '@renderer/store/convert'
import { useFinishedStore } from '@renderer/store/finished'
import {
  computePillRect,
  computeStretchKeyframes,
  TAB_INDICATOR_DURATION_MS,
  TAB_INDICATOR_EASING,
  TAB_INDICATOR_WIDTH
} from '@renderer/utils/tabIndicator'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import HeadbarItem from './Item.vue'
import OpenDirectoryMenu from './OpenDirectoryMenu.vue'

const route = useRoute()
const convertStore = useConvertStore()
const finishedStore = useFinishedStore()

const section = computed(() => sectionRecord(route))
const tabs = computed(() => getChildTabs(section.value))
const sectionLabel = computed(() => section.value?.meta.menu?.label ?? '')
const isTasks = computed(() => section.value?.name === 'tasks')
const isFinished = computed(() => section.value?.name === 'finished')
const activeTabName = computed(() => {
  const active = tabs.value.find(tab => route.matched.some(record => record.name === tab.name))
  return active?.name ? String(active.name) : ''
})

const trackRef = ref<HTMLElement | null>(null)
const indicatorRef = ref<HTMLElement | null>(null)
const indicatorReady = ref(false)
const indicatorStyle = ref<{ left: string; width: string }>({
  left: '0px',
  width: `${TAB_INDICATOR_WIDTH}px`
})

let activeAnim: Animation | null = null
let resizeObserver: ResizeObserver | null = null

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const cancelAnimation = (): void => {
  if (activeAnim) {
    activeAnim.cancel()
    activeAnim = null
  }
}

const disconnectObserver = (): void => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
}

const syncIndicator = (animate: boolean): void => {
  const trackEl = trackRef.value
  const indicatorEl = indicatorRef.value
  const activeName = activeTabName.value
  if (!trackEl || !indicatorEl || !activeName) {
    indicatorReady.value = false
    cancelAnimation()
    return
  }

  const tabEl = trackEl.querySelector<HTMLElement>(`[data-tab-name="${activeName}"]`)
  if (!tabEl) {
    indicatorReady.value = false
    cancelAnimation()
    return
  }

  const target = computePillRect(tabEl.offsetLeft, tabEl.offsetWidth)
  const wasReady = indicatorReady.value
  let from = { left: target.left, width: target.width }
  if (animate && wasReady) {
    // 取消进行中的动画前先采样实时渲染位置，确保快速连点也能从当前位置顺滑续接
    const trackRect = trackEl.getBoundingClientRect()
    const indRect = indicatorEl.getBoundingClientRect()
    from = {
      left: indRect.left - trackRect.left,
      width: indRect.width || TAB_INDICATOR_WIDTH
    }
  }

  cancelAnimation()
  indicatorStyle.value = {
    left: `${target.left}px`,
    width: `${target.width}px`
  }

  const moved = Math.abs(from.left - target.left) > 0.5 || Math.abs(from.width - target.width) > 0.5
  const shouldAnimate =
    animate && wasReady && moved && !prefersReducedMotion() && typeof indicatorEl.animate === 'function'
  indicatorReady.value = true

  if (!shouldAnimate) return

  const keyframes = computeStretchKeyframes(from, target).map(frame => ({
    left: `${frame.left}px`,
    width: `${frame.width}px`,
    offset: frame.offset
  }))
  const anim = indicatorEl.animate(keyframes, {
    duration: TAB_INDICATOR_DURATION_MS,
    easing: TAB_INDICATOR_EASING
  })
  activeAnim = anim
  anim.onfinish = () => {
    if (activeAnim === anim) activeAnim = null
  }
}

watch(
  trackRef,
  el => {
    disconnectObserver()
    cancelAnimation()
    if (!el) {
      indicatorReady.value = false
      return
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => syncIndicator(false))
      resizeObserver.observe(el)
    }
    syncIndicator(false)
  },
  { immediate: true, flush: 'post' }
)

watch(
  [activeTabName, () => section.value?.name],
  ([, newSection], [, oldSection]) => {
    if (newSection !== oldSection) {
      syncIndicator(false)
      return
    }
    void nextTick(() => syncIndicator(true))
  },
  { flush: 'post' }
)

watch(
  () => convertStore.pendingCount,
  () => {
    void nextTick(() => syncIndicator(false))
  },
  { flush: 'post' }
)

onMounted(() => {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => syncIndicator(false))
  }
})

onBeforeUnmount(() => {
  cancelAnimation()
  disconnectObserver()
})
</script>
