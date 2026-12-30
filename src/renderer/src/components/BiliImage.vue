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

<script lang="ts">
const MAX_LOADED_CACHE = 2000
const loadedUrls = new Set<string>()

function markUrlLoaded(url: string): void {
  if (loadedUrls.has(url)) return
  loadedUrls.add(url)
  if (loadedUrls.size > MAX_LOADED_CACHE) {
    const oldest = loadedUrls.values().next().value
    if (oldest !== undefined) loadedUrls.delete(oldest)
  }
}
</script>

<script setup lang="ts">
import { Tv as TvIcon } from '@lucide/vue'
import { formatBiliImage, safeCover, type BiliImagePreset } from '@renderer/utils/media'
import { computed, nextTick, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    src?: string
    preset?: BiliImagePreset
    placeholderPreset?: BiliImagePreset
    eager?: boolean
    alt?: string
    imgClass?: string
  }>(),
  {
    src: '',
    preset: 'card',
    placeholderPreset: undefined,
    eager: false,
    alt: '',
    imgClass: ''
  }
)

const usingFallback = ref(false)
const failed = ref(false)
const loaded = ref(false)
const instant = ref(false)
const placeholderReady = ref(false)
const imgRef = ref<HTMLImageElement | null>(null)

const primarySrc = computed(() => formatBiliImage(props.src, props.preset))
const rawSrc = computed(() => safeCover(props.src))
const activeSrc = computed(() => (usingFallback.value ? rawSrc.value : primarySrc.value))
const placeholderSrc = computed(() =>
  props.placeholderPreset && props.placeholderPreset !== props.preset
    ? formatBiliImage(props.src, props.placeholderPreset)
    : ''
)
const showPlaceholder = computed(() => Boolean(placeholderSrc.value) && !loaded.value && !failed.value)
const showShimmer = computed(
  () => Boolean(activeSrc.value) && !loaded.value && !failed.value && !placeholderReady.value
)

watch(
  [primarySrc, rawSrc, placeholderSrc],
  () => {
    usingFallback.value = false
    failed.value = false
    const cached = Boolean(primarySrc.value && loadedUrls.has(primarySrc.value))
    loaded.value = cached
    instant.value = cached
    placeholderReady.value = Boolean(placeholderSrc.value && loadedUrls.has(placeholderSrc.value))
    void nextTick(() => {
      const el = imgRef.value
      if (!loaded.value && activeSrc.value && el?.complete && el.naturalWidth > 0) {
        markUrlLoaded(activeSrc.value)
        loaded.value = true
        instant.value = true
      }
    })
  },
  { immediate: true }
)

const onLoad = (): void => {
  if (activeSrc.value) markUrlLoaded(activeSrc.value)
  loaded.value = true
}

const onError = (): void => {
  if (!usingFallback.value && rawSrc.value && rawSrc.value !== primarySrc.value) {
    usingFallback.value = true
    const rawCached = loadedUrls.has(rawSrc.value)
    loaded.value = rawCached
    instant.value = rawCached
    return
  }
  failed.value = true
}

const onPlaceholderLoad = (): void => {
  if (placeholderSrc.value) markUrlLoaded(placeholderSrc.value)
  placeholderReady.value = true
}
</script>
