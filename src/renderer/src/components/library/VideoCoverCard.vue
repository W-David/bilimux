<template>
  <button
    type="button"
    class="cv-video-card flex w-full cursor-pointer flex-col gap-2 rounded-lg p-2 text-left transition-colors duration-150"
    :class="selected ? 'bg-white/4' : 'hover:bg-white/4'"
    @click="emit('select')">
    <div
      class="relative aspect-video overflow-hidden rounded-lg bg-muted"
      :class="selected ? 'outline-2 outline-offset-2 outline-primary' : ''">
      <BiliImage
        :src="video.cover"
        preset="card"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8 text-faint" />
        </template>
      </BiliImage>
      <div
        v-if="badge.label"
        class="absolute top-2 left-2 rounded-sm px-1.5 py-0.5 text-[11px] font-medium leading-none"
        :class="badge.status === 'completed' ? 'bg-[#2f7d5a] text-white' : 'bg-primary text-primary-foreground'">
        {{ badge.label }}
      </div>
      <div
        class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-linear-to-t from-black/75 via-black/30 to-transparent px-2 pb-1.5 pt-7 text-[11px] font-medium leading-none text-white/90 tabular-nums">
        <span class="flex min-w-0 items-center gap-2.5">
          <span
            v-if="playText"
            class="inline-flex items-center gap-1">
            <PlayIcon class="size-3 shrink-0" />
            {{ playText }}
          </span>
          <span
            v-if="danmakuText"
            class="inline-flex items-center gap-1">
            <MessageSquareIcon class="size-3 shrink-0" />
            {{ danmakuText }}
          </span>
        </span>
        <span v-if="video.duration">{{ formatDuration(video.duration) }}</span>
      </div>
    </div>
    <div class="min-w-0 px-0.5">
      <div
        class="line-clamp-2 text-[13px] font-medium leading-5"
        :class="selected ? 'text-foreground' : 'text-foreground/85'">
        {{ video.title }}
      </div>
      <div class="mt-1 flex items-center gap-1 text-xs text-faint">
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
import { MessageSquare as MessageSquareIcon, Play as PlayIcon, Tv as TvIcon } from '@lucide/vue'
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
