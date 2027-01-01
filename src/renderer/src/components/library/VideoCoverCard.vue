<template>
  <button
    type="button"
    class="cv-video-card video-cover-card relative flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2 text-left"
    :class="selected ? 'is-selected' : ''"
    v-bind="hoverPrefetchHandlers"
    @click="emit('select')">
    <div class="relative aspect-video overflow-hidden rounded-sm bg-muted">
      <BiliImage
        :src="video.cover"
        preset="card"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8 text-faint" />
        </template>
      </BiliImage>
      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 cover-bottom-scrim" />
      <div
        v-if="badge.label && badge.status !== 'completed'"
        class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-primary/95 px-2 py-1 text-[10px] font-medium leading-none tracking-wide text-primary-foreground shadow-[0_2px_8px_rgba(0,0,0,0.35)] backdrop-blur-md">
        {{ badge.label }}
      </div>
      <div
        class="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-2 pb-1.5 text-[10px] font-medium leading-none text-white/90 tabular-nums">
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
        class="line-clamp-2 h-9 text-xs font-medium leading-[18px]"
        :class="selected ? 'text-primary' : 'text-foreground/85'">
        {{ video.title }}
      </div>
      <div class="mt-1 flex min-w-0 items-center justify-between gap-2 text-[11px] text-faint">
        <span
          v-if="video.upper.name"
          class="inline-flex min-w-0 items-center gap-1.5">
          <UserAvatar
            :src="video.upper.face"
            size="xs" />
          <span class="min-w-0 truncate">{{ video.upper.name }}</span>
        </span>
        <span
          v-if="favDateText"
          class="inline-flex shrink-0 items-center gap-1 leading-none"
          title="收藏时间">
          <BookmarkCheckIcon class="size-3 shrink-0" />
          {{ favDateText }}
        </span>
      </div>
    </div>
    <span
      v-if="badge.status === 'completed'"
      class="absolute top-3 right-3 inline-flex size-5 shrink-0 items-center justify-center rounded-sm bg-black/55 p-0.5"
      title="已下载"
      aria-label="已下载">
      <HardDriveIcon
        class="size-4 text-white/85"
        :stroke-width="2" />
    </span>
  </button>
</template>

<script setup lang="ts">
import {
  BookmarkCheck as BookmarkCheckIcon,
  HardDrive as HardDriveIcon,
  MessageSquare as MessageSquareIcon,
  Play as PlayIcon,
  Tv as TvIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import UserAvatar from '@renderer/components/UserAvatar.vue'
import { useHoverPrefetch } from '@renderer/composables/useHoverPrefetch'
import { prefetchVideoOnHover } from '@renderer/services/libraryPrefetch'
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
const { handlers: hoverPrefetchHandlers } = useHoverPrefetch(() => prefetchVideoOnHover(props.video))
const badge = computed(() => downloadStore.videoBadge(props.video.bvid, Number(props.video.page) || 0))
const playText = computed(() => formatCount(props.video.cnt_info?.play))
const danmakuText = computed(() => formatCount(props.video.cnt_info?.danmaku))
const favDateText = computed(() => formatShortDate(props.video.favTime))
</script>

<style scoped>
.video-cover-card {
  border: 1px solid transparent;
  transform: translateY(0);
  transition:
    transform 340ms cubic-bezier(0.25, 0.8, 0.25, 1),
    border-color 240ms ease,
    box-shadow 240ms ease,
    color 180ms ease;
  will-change: transform;
}

.video-cover-card:hover,
.video-cover-card.is-selected {
  transition:
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 200ms ease,
    box-shadow 200ms ease,
    color 180ms ease;
}

.video-cover-card:hover {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 7%);
  box-shadow:
    0 10px 24px -14px rgb(0 0 0 / 85%),
    inset 0 1px 0 rgb(255 255 255 / 5%);
}

.video-cover-card.is-selected {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 11%);
  background: linear-gradient(180deg, rgb(255 255 255 / 5%), rgb(255 255 255 / 2.5%));
  box-shadow:
    0 12px 28px -14px rgb(0 0 0 / 90%),
    0 2px 6px rgb(0 0 0 / 30%),
    inset 0 1px 0 rgb(255 255 255 / 9%);
}
@media (prefers-reduced-motion: reduce) {
  .video-cover-card,
  .video-cover-card:hover,
  .video-cover-card.is-selected {
    transform: none;
  }
}
</style>
