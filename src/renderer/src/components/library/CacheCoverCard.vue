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
      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 cover-bottom-scrim" />
    </div>
    <div class="min-w-0 flex flex-col flex-1 px-0.5">
      <div class="line-clamp-2 h-9 text-xs text-foreground/85 leading-[18px]">{{ task.title }}</div>
      <div class="mt-1 flex min-w-0 shrink-0 items-center justify-between gap-2 text-[11px] text-faint">
        <span
          class="inline-flex min-w-0 items-center gap-1 leading-none tabular-nums"
          :title="sizeText">
          <HardDriveIcon class="size-3 shrink-0 text-faint/80" />
          <span class="truncate">{{ sizeText || '—' }}</span>
        </span>
        <TaskActionButton
          v-if="playable"
          label="播放"
          :icon="PlayIcon"
          show-label
          @click="emit('play')" />
        <Button
          v-else-if="canConvert"
          variant="ghost"
          size="sm"
          class="h-7 shrink-0 gap-1.5 rounded-lg border-0 px-2.5 text-[11px] font-medium text-subtle hover:bg-white/8 hover:text-primary dark:hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="busy || converting"
          @click="emit('convert')">
          <FilmIcon class="size-3.5" />
          转换
        </Button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Film as FilmIcon, HardDrive as HardDriveIcon, Play as PlayIcon, Tv as TvIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import TaskActionButton from '@renderer/components/TaskActionButton.vue'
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
