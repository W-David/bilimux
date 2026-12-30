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

<script setup lang="ts">
import { Tv as TvIcon } from '@lucide/vue'
import { isImageUrlLoaded, markImageUrlLoaded } from '@renderer/utils/image-cache'
import { toCachedRemoteImageUrl, toLocalImageUrl, type BiliImagePreset } from '@renderer/utils/media'
import { computed, nextTick, ref, watch } from 'vue'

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
const showPlaceholder = computed(() => Boolean(placeholderSrc.value) && !loaded.value && !failed.value)
const showShimmer = computed(
  () => Boolean(activeSrc.value) && !loaded.value && !failed.value && !placeholderReady.value
)

watch(
  [candidates, placeholderSrc],
  () => {
    candidateIndex.value = 0
    failed.value = false
    const first = candidates.value[0] ?? ''
    const cached = isImageUrlLoaded(first)
    loaded.value = cached
    instant.value = cached
    placeholderReady.value = isImageUrlLoaded(placeholderSrc.value)
    void nextTick(() => {
      const el = imgRef.value
      if (!loaded.value && activeSrc.value && el?.complete && el.naturalWidth > 0) {
        markImageUrlLoaded(activeSrc.value)
        loaded.value = true
        instant.value = true
      }
    })
  },
  { immediate: true }
)

const onLoad = (): void => {
  if (activeSrc.value) markImageUrlLoaded(activeSrc.value)
  loaded.value = true
}

const onError = (): void => {
  if (candidateIndex.value + 1 < candidates.value.length) {
    candidateIndex.value += 1
    const nextCached = isImageUrlLoaded(activeSrc.value)
    loaded.value = nextCached
    instant.value = nextCached
    return
  }
  failed.value = true
}

const onPlaceholderLoad = (): void => {
  if (placeholderSrc.value) markImageUrlLoaded(placeholderSrc.value)
  placeholderReady.value = true
}
</script>
