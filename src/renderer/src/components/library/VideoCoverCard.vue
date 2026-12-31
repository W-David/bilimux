<template>
  <button
    type="button"
    class="cv-video-card flex w-full cursor-pointer flex-col gap-2 p-2 text-left rounded-lg transition-colors duration-200 hover:bg-white/4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
    @click="emit('select')">
    <div
      class="relative aspect-video overflow-hidden rounded-lg bg-gray-900"
      :class="selected ? 'outline-2 outline-offset-2 outline-pink-400' : ''">
      <BiliImage
        :src="video.cover"
        preset="card"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8" />
        </template>
      </BiliImage>
      <div
        v-if="badge.label"
        class="absolute top-1.5 left-1.5 rounded-sm px-1.5 py-0.5 text-2xs text-white"
        :class="badge.status === 'completed' ? 'bg-green-600/80' : 'bg-pink-500/85'">
        {{ badge.label }}
      </div>
      <div
        class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-linear-to-t from-black/70 to-transparent px-1.5 pb-1.5 pt-6 text-2xs text-white/90">
        <span class="flex min-w-0 items-center gap-2">
          <span
            v-if="playText"
            class="inline-flex items-center gap-0.5 tabular-nums">
            <PlayIcon class="size-2.5 shrink-0 fill-current" />
            {{ playText }}
          </span>
          <span
            v-if="danmakuText"
            class="inline-flex items-center gap-0.5 tabular-nums">
            <MessageSquareTextIcon class="size-2.5 shrink-0" />
            {{ danmakuText }}
          </span>
        </span>
        <span
          v-if="video.duration"
          class="shrink-0 tabular-nums">
          {{ formatDuration(video.duration) }}
        </span>
      </div>
    </div>
    <div class="min-w-0 px-0.5">
      <div
        class="h-10 line-clamp-2 text-xs leading-5"
        :class="selected ? 'text-pink-300' : 'text-[#f6f6f6]'">
        {{ video.title }}
      </div>
      <div class="mt-1 flex items-center gap-1 text-xs text-gray-500">
        <span
          v-if="video.upper.name"
          class="truncate">
          {{ video.upper.name }}
        </span>
        <span v-if="video.upper.name && dateText">·</span>
        <span v-if="dateText">{{ dateText }}</span>
      </div>
    </div>
  </button>
</template>

<script setup lang="ts">
import { MessageSquareText as MessageSquareTextIcon, Play as PlayIcon, Tv as TvIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { useDownloadStore } from '@renderer/store/download'
import { formatCount, formatDuration, formatShortDate } from '@renderer/utils/media'
import type { FavoriteResource } from '@shared/types'
import { computed } from 'vue'

const props = defineProps<{
  video: FavoriteResource
  selected?: boolean
  eager?: boolean
}>()

const emit = defineEmits<{
  (e: 'select'): void
}>()

const downloadStore = useDownloadStore()
const badge = computed(() => downloadStore.videoBadge(props.video.bvid, Number(props.video.page) || 0))
const playText = computed(() => formatCount(props.video.cnt_info?.play))
const danmakuText = computed(() => formatCount(props.video.cnt_info?.danmaku))
const dateText = computed(() => formatShortDate(props.video.pubtime || props.video.ctime))
</script>
