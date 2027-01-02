<template>
  <div class="h-full min-w-0 overflow-x-hidden border-r border-border bg-sidebar">
    <TooltipProvider
      :delay-duration="150"
      :skip-delay-duration="250">
      <div
        ref="trackRef"
        class="relative flex h-full min-w-0 flex-col items-center px-2 pt-(--headbar-height) pb-4">
        <div class="flex w-full min-w-0 flex-col items-center gap-2">
          <SidebarItem
            v-for="item in primaryMenus"
            :key="String(item.name)"
            :to="String(item.name)" />
        </div>
        <div class="flex-1"></div>
        <div class="flex w-full min-w-0 flex-col items-center gap-2">
          <SidebarItem
            v-if="secondaryMenu"
            :to="String(secondaryMenu.name)" />
        </div>
        <span
          ref="indicatorRef"
          aria-hidden="true"
          class="pointer-events-none absolute left-0 w-[3px] rounded-r-full bg-primary transition-opacity duration-150"
          :class="indicatorReady ? 'opacity-100' : 'opacity-0'"
          :style="indicatorStyle" />
      </div>
    </TooltipProvider>
  </div>
</template>

<script setup lang="ts">
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { getChildMenus, sectionRecord } from '@renderer/router/utils'
import {
  computePillRect,
  computeStretchKeyframes,
  SIDEBAR_INDICATOR_HEIGHT,
  SIDEBAR_INDICATOR_MAX_STRETCH,
  TAB_INDICATOR_DURATION_MS,
  TAB_INDICATOR_EASING
} from '@renderer/utils/tabIndicator'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SidebarItem from './Item.vue'

const route = useRoute()
const router = useRouter()
const main = router.getRoutes().find(record => record.name === 'main')
const menus = getChildMenus(main)

const primaryMenus = menus.filter(item => String(item.name) !== 'prefer')
const secondaryMenu = menus.find(item => String(item.name) === 'prefer')

const section = computed(() => sectionRecord(route))
const activeMenuName = computed(() => (section.value?.name ? String(section.value.name) : ''))

const trackRef = ref<HTMLElement | null>(null)
const indicatorRef = ref<HTMLElement | null>(null)
const indicatorReady = ref(false)
const indicatorStyle = ref<{ top: string; height: string }>({
  top: '0px',
  height: `${SIDEBAR_INDICATOR_HEIGHT}px`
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
  const activeName = activeMenuName.value
  if (!trackEl || !indicatorEl || !activeName) {
    indicatorReady.value = false
    cancelAnimation()
    return
  }

  const itemEl = trackEl.querySelector<HTMLElement>(`[data-menu-name="${activeName}"]`)
  if (!itemEl) {
    indicatorReady.value = false
    cancelAnimation()
    return
  }

  const trackRect = trackEl.getBoundingClientRect()
  const itemRect = itemEl.getBoundingClientRect()
  if (itemRect.height <= 0) {
    indicatorReady.value = false
    cancelAnimation()
    return
  }

  const itemTop = itemRect.top - trackRect.top
  const target = computePillRect(itemTop, itemRect.height, SIDEBAR_INDICATOR_HEIGHT)
  const wasReady = indicatorReady.value
  let from = { left: target.left, width: target.width }
  if (animate && wasReady) {
    // 取消进行中的动画前先采样实时渲染位置，确保快速连点也能从当前位置顺滑续接
    const indRect = indicatorEl.getBoundingClientRect()
    from = {
      left: indRect.top - trackRect.top,
      width: indRect.height || SIDEBAR_INDICATOR_HEIGHT
    }
  }

  cancelAnimation()
  indicatorStyle.value = {
    top: `${target.left}px`,
    height: `${target.width}px`
  }

  const moved = Math.abs(from.left - target.left) > 0.5 || Math.abs(from.width - target.width) > 0.5
  const shouldAnimate =
    animate && wasReady && moved && !prefersReducedMotion() && typeof indicatorEl.animate === 'function'
  indicatorReady.value = true

  if (!shouldAnimate) return

  const keyframes = computeStretchKeyframes(from, target, SIDEBAR_INDICATOR_MAX_STRETCH).map(frame => ({
    top: `${frame.left}px`,
    height: `${frame.width}px`,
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
  activeMenuName,
  () => {
    void nextTick(() => syncIndicator(true))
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

<style lang="css" scoped></style>
