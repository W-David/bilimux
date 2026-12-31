<template>
  <div
    class="cv-video-card flex w-full flex-col gap-2 overflow-hidden rounded-xl p-2 text-left transition-colors duration-150 hover:bg-white/4">
    <div class="relative aspect-video overflow-hidden bg-muted rounded-sm">
      <BiliImage
        :src="cover"
        :local-path="task.coverPath"
        preset="card"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8 text-faint" />
        </template>
      </BiliImage>
    </div>
    <div class="min-w-0 flex flex-col flex-1 px-0.5">
      <div class="line-clamp-2 h-10 text-[13px] text-foreground/85 leading-5">{{ task.title }}</div>
      <div class="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-faint shrink-0">
        <template v-if="task.uname">
          <span class="min-w-0 truncate">{{ task.uname }}</span>
        </template>
        <span
          v-if="sizeText"
          class="ml-auto shrink-0 tabular-nums">
          {{ sizeText }}
        </span>
      </div>
      <div class="mt-2 flex items-center justify-between gap-2">
        <span
          class="inline-flex min-w-0 items-center gap-1.5 text-xs"
          :class="playable ? 'text-[#4cc38a]' : 'text-subtle'">
          <component
            :is="playable ? CircleCheckIcon : HourglassIcon"
            class="size-3.5 shrink-0" />
          <span class="truncate">{{ playable ? '已完成' : '待转换' }}</span>
        </span>
        <button
          v-if="playable"
          type="button"
          class="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/8 bg-white/6 px-3 text-xs font-medium text-foreground/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm transition-all duration-150 hover:border-primary/25 hover:bg-primary/10 hover:text-primary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          @click="emit('play')">
          <PlayIcon class="size-3.5 fill-current" />
          播放
        </button>
        <button
          v-else-if="canConvert"
          type="button"
          class="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-3 text-xs font-medium text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-150 hover:border-primary/35 hover:bg-primary/16 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-primary/20 disabled:hover:bg-primary/10 disabled:active:scale-100"
          :disabled="busy || converting"
          @click="emit('convert')">
          <FilmIcon class="size-3.5" />
          转换
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  CircleCheck as CircleCheckIcon,
  Film as FilmIcon,
  Hourglass as HourglassIcon,
  Play as PlayIcon,
  Tv as TvIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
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
const canConvert = computed(() => !playable.value && props.task.sourceExists === true)
const sizeText = computed(() => formatFileSize(props.task.fileSize) || '')
</script>
