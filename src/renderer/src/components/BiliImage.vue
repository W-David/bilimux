<template>
  <div class="relative h-full w-full overflow-hidden">
    <div
      v-if="showShimmer"
      class="bili-img-shimmer pointer-events-none absolute inset-0" />
    <div
      v-if="!activeSrc || failed"
      class="flex h-full w-full items-center justify-center text-gray-600">
      <slot name="fallback">
        <TvIcon class="size-6" />
      </slot>
    </div>
    <!-- 换图期间保留上一张已显示的图作为底层，避免新图加载时出现透明空窗 -->
    <img
      v-if="previousSrc"
      :src="previousSrc"
      referrerpolicy="no-referrer"
      decoding="async"
      class="pointer-events-none absolute inset-0 h-full w-full object-cover"
      :class="imgClass"
      alt=""
      aria-hidden="true" />
    <img
      v-if="showPlaceholder"
      :src="placeholderSrc"
      referrerpolicy="no-referrer"
      decoding="async"
      class="pointer-events-none absolute inset-0 h-full w-full object-cover"
      alt=""
      @load="onPlaceholderLoad" />
    <img
      v-if="activeSrc && !failed"
      ref="imgRef"
      :src="activeSrc"
      :alt="alt"
      :loading="eager ? 'eager' : 'lazy'"
      v-bind="eager ? { fetchpriority: 'high' } : undefined"
      decoding="async"
      referrerpolicy="no-referrer"
      :class="[
        'relative block h-full w-full object-cover',
        imgClass,
        loaded ? 'opacity-100' : 'opacity-0',
        instant ? '' : 'transition-opacity duration-200 ease-out'
      ]"
      @load="onLoad"
      @error="onError" />
  </div>
</template>

<script setup lang="ts">
import { Tv as TvIcon } from '@lucide/vue'
import { isImageUrlLoaded, markImageUrlLoaded } from '@renderer/utils/image-cache'
import { toCachedRemoteImageUrl, toLocalImageUrl, type BiliImagePreset } from '@renderer/utils/media'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const PREVIOUS_FADE_MS = 220

const props = withDefaults(
  defineProps<{
    src?: string
    localPath?: string
    preset?: BiliImagePreset
    placeholderPreset?: BiliImagePreset
    eager?: boolean
    alt?: string
    imgClass?: string
  }>(),
  {
    src: '',
    localPath: '',
    preset: 'card',
    placeholderPreset: undefined,
    eager: false,
    alt: '',
    imgClass: ''
  }
)

const candidateIndex = ref(0)
const failed = ref(false)
const loaded = ref(false)
const instant = ref(false)
const placeholderReady = ref(false)
const imgRef = ref<HTMLImageElement | null>(null)
/** 上一张已成功显示的图，作为换图期间可见的底层 */
const previousSrc = ref('')
/** 当前已成功显示（或已就绪）的 activeSrc */
const shownSrc = ref('')
let previousTimer: ReturnType<typeof setTimeout> | null = null

const candidates = computed<string[]>(() => {
  const list: string[] = []
  if (props.localPath) {
    const localUrl = toLocalImageUrl(props.localPath)
    if (localUrl) list.push(localUrl)
  }
  if (props.src) {
    const primary = toCachedRemoteImageUrl(props.src, props.preset)
    if (primary && !list.includes(primary)) list.push(primary)
    const raw = toCachedRemoteImageUrl(props.src, 'raw')
    if (raw && !list.includes(raw)) list.push(raw)
  }
  return list
})

const activeSrc = computed(() => candidates.value[candidateIndex.value] ?? '')
const placeholderSrc = computed(() =>
  props.placeholderPreset && props.placeholderPreset !== props.preset && !props.localPath
    ? toCachedRemoteImageUrl(props.src, props.placeholderPreset)
    : ''
)
const showPlaceholder = computed(
  () => Boolean(placeholderSrc.value) && !loaded.value && !failed.value && !previousSrc.value
)
const showShimmer = computed(
  () => Boolean(activeSrc.value) && !loaded.value && !failed.value && !placeholderReady.value && !previousSrc.value
)

function clearPreviousTimer(): void {
  if (!previousTimer) return
  clearTimeout(previousTimer)
  previousTimer = null
}

function releasePrevious(delay: number): void {
  clearPreviousTimer()
  if (!previousSrc.value) return
  if (delay <= 0) {
    previousSrc.value = ''
    return
  }
  previousTimer = setTimeout(() => {
    previousTimer = null
    previousSrc.value = ''
  }, delay)
}

watch(
  [candidates, placeholderSrc],
  () => {
    clearPreviousTimer()
    const list = candidates.value
    const first = list[0] ?? ''

    // 地址被清空：直接回到占位态，不保留旧图
    if (!first) {
      previousSrc.value = ''
      shownSrc.value = ''
      candidateIndex.value = 0
      failed.value = false
      loaded.value = false
      instant.value = false
      placeholderReady.value = false
      return
    }

    // 换源前先把上一张成功显示的图固定为底层
    if (shownSrc.value && shownSrc.value !== first) {
      previousSrc.value = shownSrc.value
    }

    candidateIndex.value = 0
    failed.value = false
    const cached = isImageUrlLoaded(first)
    loaded.value = cached
    instant.value = cached
    placeholderReady.value = isImageUrlLoaded(placeholderSrc.value)
    void nextTick(() => {
      if (activeSrc.value !== first) return
      const el = imgRef.value
      if (!el?.complete || el.naturalWidth <= 0) return
      markImageUrlLoaded(first)
      shownSrc.value = first
      if (!loaded.value) {
        loaded.value = true
        instant.value = true
      }
      // 图片已完整解码，可直接移除底层
      releasePrevious(0)
    })
  },
  { immediate: true }
)

const onLoad = (): void => {
  const src = activeSrc.value
  if (!src) return
  markImageUrlLoaded(src)
  shownSrc.value = src
  const skipTransition = instant.value
  loaded.value = true
  if (previousSrc.value === src) {
    releasePrevious(0)
  } else if (previousSrc.value) {
    releasePrevious(skipTransition ? 0 : PREVIOUS_FADE_MS)
  }
}

const onError = (): void => {
  if (candidateIndex.value + 1 < candidates.value.length) {
    candidateIndex.value += 1
    const nextCached = isImageUrlLoaded(activeSrc.value)
    loaded.value = nextCached
    instant.value = nextCached
    return
  }
  clearPreviousTimer()
  previousSrc.value = ''
  shownSrc.value = ''
  loaded.value = false
  instant.value = false
  failed.value = true
}

const onPlaceholderLoad = (): void => {
  if (placeholderSrc.value) markImageUrlLoaded(placeholderSrc.value)
  placeholderReady.value = true
}

onBeforeUnmount(clearPreviousTimer)
</script>
