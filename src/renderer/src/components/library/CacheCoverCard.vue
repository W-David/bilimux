<template>
  <button
    type="button"
    class="cv-video-card group flex w-full flex-col gap-2 overflow-hidden rounded-xl text-left transition-colors duration-200 p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
    :class="actionable ? 'cursor-pointer hover:bg-white/4' : 'cursor-default'"
    @click="onClick">
    <div class="relative aspect-video overflow-hidden bg-gray-900 rounded-lg">
      <BiliImage
        :src="cover"
        :local-path="task.coverPath"
        preset="card"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8" />
        </template>
      </BiliImage>
      <div
        v-if="pendingBadge"
        class="absolute top-1.5 left-1.5 rounded-sm px-1.5 py-0.5 text-2xs text-white"
        :class="pendingBadge.cls">
        {{ pendingBadge.label }}
      </div>
      <div
        v-if="converting"
        class="absolute inset-0 flex items-center justify-center bg-black/40">
        <ProgressRing
          compact
          :percent="task.progress" />
      </div>
      <div
        v-else-if="playable"
        class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <div class="flex size-12 items-center justify-center rounded-full bg-black/60 text-white">
          <PlayIcon class="size-6 fill-white" />
        </div>
      </div>
      <div
        v-else-if="convertible && !props.busy"
        class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <div class="flex size-12 items-center justify-center rounded-full bg-black/60 text-white">
          <component
            :is="convertActionIcon"
            class="size-6" />
        </div>
      </div>
    </div>
    <div class="min-w-0 flex flex-col flex-1">
      <div class="line-clamp-2 text-xs text-[#f6f6f6] leading-5 flex-1">{{ task.title }}</div>
      <div class="mt-1.5 flex min-w-0 items-center gap-1.5 text-2xs text-gray-500 shrink-0">
        <template v-if="task.uname">
          <span class="min-w-0 truncate">{{ task.uname }}</span>
        </template>
        <span
          v-if="sizeText"
          class="ml-auto shrink-0 tabular-nums">
          {{ sizeText }}
        </span>
      </div>
    </div>
  </button>
</template>

<script setup lang="ts">
import { Film as FilmIcon, Play as PlayIcon, RotateCcw as RotateCcwIcon, Tv as TvIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import ProgressRing from '@renderer/components/ProgressRing.vue'
import type { ConvertTask } from '@renderer/types/convert'
import { formatFileSize } from '@renderer/utils/media'
import { computed } from 'vue'

const CONVERTING = new Set(['waiting', 'preprocess', 'importing', 'writing'])

const props = withDefaults(
  defineProps<{
    task: ConvertTask
    busy?: boolean
    eager?: boolean
  }>(),
  {
    busy: false,
    eager: false
  }
)

const emit = defineEmits<{
  (e: 'play'): void
  (e: 'convert'): void
}>()

const cover = computed(() => props.task.coverUrl || '')
const converting = computed(() => CONVERTING.has(props.task.status))
const playable = computed(() => {
  if (!props.task.outputPath) return false
  if (props.task.fileExists === false) return false
  return props.task.status === 'success' || props.task.status === 'skipped'
})
const convertible = computed(() => !converting.value && !playable.value && props.task.sourceExists === true)
const actionable = computed(() => playable.value || (convertible.value && !props.busy))
const pendingBadge = computed(() => {
  if (!convertible.value) return null
  if (props.task.status === 'fail') return { label: '转换失败', cls: 'bg-red-500/80' }
  if (props.task.status === 'interrupted') return { label: '转换中断', cls: 'bg-amber-500/80' }
  return { label: '待转换', cls: 'bg-pink-500/85' }
})
const convertActionIcon = computed(() =>
  props.task.status === 'fail' || props.task.status === 'interrupted' ? RotateCcwIcon : FilmIcon
)
const sizeText = computed(() => formatFileSize(props.task.fileSize) || '')

const onClick = (): void => {
  if (playable.value) {
    emit('play')
    return
  }
  if (convertible.value && !props.busy) {
    emit('convert')
  }
}
</script>
