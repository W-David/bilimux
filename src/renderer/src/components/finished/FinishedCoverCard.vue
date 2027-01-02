<template>
  <article
    role="button"
    tabindex="0"
    :aria-pressed="selected"
    class="cv-video-card finished-cover-card group flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    :class="selected ? 'is-selected' : ''"
    @click="emit('select')"
    @dblclick="onDoubleClick"
    @keydown.enter.prevent="emit('select')"
    @keydown.space.prevent="emit('select')">
    <div
      class="finished-stack-wrap"
      :class="isCollection ? 'is-collection' : ''">
      <div class="relative z-[2] aspect-video w-full overflow-hidden rounded-md border border-white/6 bg-muted">
        <BiliImage
          :src="item.cover"
          :local-path="item.localCoverPath"
          preset="card"
          :eager="eager"
          class="finished-cover-img h-full w-full">
          <template #fallback>
            <TvIcon class="size-8 text-faint" />
          </template>
        </BiliImage>
        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 cover-bottom-scrim" />

        <!-- 顶部角标：左为 B 站原色番剧/剧集标识，右为集数徽章或单视频定位按钮 -->
        <div class="absolute inset-x-0 top-2 z-10 flex items-start justify-between gap-2 pr-2">
          <span
            v-if="item.ogvBadge"
            class="inline-flex items-center rounded-r-sm px-1.5 py-0.5 text-[11px] font-medium leading-tight text-white shadow-sm"
            :class="item.kind === 'ogv-cinema' ? 'bg-[#0B91BE]' : 'bg-[#D44E7D]'">
            {{ item.ogvBadge }}
          </span>
          <span v-else />

          <span
            v-if="isCollection"
            class="inline-flex items-center gap-1 rounded-md bg-black/60 px-2 py-0.5 text-[11px] font-medium leading-tight text-white/92 backdrop-blur-md tabular-nums">
            <LayersIcon class="size-3 shrink-0 opacity-85" />
            {{ countBadge }}
          </span>
          <button
            v-else
            type="button"
            title="在文件夹中显示"
            aria-label="在文件夹中显示"
            class="finished-hover-action inline-flex size-6 cursor-pointer items-center justify-center rounded-md bg-black/60 text-white/85 backdrop-blur-md hover:bg-black/80 hover:text-white"
            @click.stop="emit('reveal')">
            <FolderOpenIcon class="size-3.5" />
          </button>
        </div>

        <!-- 悬停中心毛玻璃播放按钮 -->
        <div class="finished-play-overlay pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <button
            type="button"
            :aria-label="`播放 ${item.title}`"
            class="pointer-events-auto inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/18 text-white ring-1 ring-white/35 backdrop-blur-md transition-colors hover:bg-white/28"
            @click.stop="emit('play')">
            <PlayIcon class="size-5 translate-x-[1px] fill-current" />
          </button>
        </div>

        <!-- 底部规格 / 文件数 与总体积 -->
        <div
          class="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2 px-2 pb-1.5 text-[11px] font-medium leading-none text-white/90 tabular-nums">
          <span
            v-if="bottomLeftText"
            class="rounded bg-black/52 px-1.5 py-0.5 backdrop-blur-sm">
            {{ bottomLeftText }}
          </span>
          <span v-else />
          <span class="drop-shadow">{{ sizeText }}</span>
        </div>
      </div>
    </div>

    <div class="min-w-0 space-y-1 px-0.5">
      <h3
        class="line-clamp-2 h-9 text-xs font-medium leading-[18px]"
        :class="selected ? 'text-primary' : 'text-foreground/88'">
        {{ item.title }}
      </h3>
      <div class="flex items-center justify-between gap-2 text-[11px] text-faint">
        <span class="min-w-0 truncate">{{ item.subtitle }}</span>
        <span class="shrink-0 tabular-nums">{{ footerRightText }}</span>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { FolderOpen as FolderOpenIcon, Layers as LayersIcon, Play as PlayIcon, Tv as TvIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { formatFileSize } from '@renderer/utils/media'
import { formatFinishedCountBadge, qnShortLabel, type FinishedItem } from '@shared/finished'
import { computed } from 'vue'

const props = defineProps<{
  item: FinishedItem
  selected?: boolean
  eager?: boolean
}>()

const emit = defineEmits<{
  select: []
  play: []
  reveal: []
}>()

const isCollection = computed(() => props.item.kind !== 'single')
const countBadge = computed(() => formatFinishedCountBadge(props.item))
const sizeText = computed(() => formatFileSize(props.item.totalSize) || '')
const bottomLeftText = computed(() => {
  if (isCollection.value) return `${props.item.episodes.length} 个本地文件`
  return qnShortLabel(props.item.qn)
})
const footerRightText = computed(() => {
  if (!isCollection.value) return ''
  return props.item.ogvBadge || '合集'
})

const onDoubleClick = (): void => {
  if (!isCollection.value) emit('play')
}
</script>

<style scoped>
.finished-stack-wrap {
  position: relative;
  padding-top: 8px;
}

.finished-stack-wrap.is-collection::before,
.finished-stack-wrap.is-collection::after {
  content: '';
  position: absolute;
  border-radius: 6px;
  pointer-events: none;
  transition:
    transform 240ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 220ms ease;
}

.finished-stack-wrap.is-collection::before {
  top: 0;
  left: 16px;
  right: 16px;
  height: 16px;
  background: rgb(255 255 255 / 6%);
  border: 1px solid rgb(255 255 255 / 8%);
  z-index: 0;
}

.finished-stack-wrap.is-collection::after {
  top: 4px;
  left: 8px;
  right: 8px;
  height: 16px;
  background: #232327;
  border: 1px solid rgb(255 255 255 / 10%);
  z-index: 1;
}

.finished-cover-card {
  border: 1px solid transparent;
  transform: translateY(0);
  transition:
    transform 300ms cubic-bezier(0.25, 0.8, 0.25, 1),
    border-color 220ms ease,
    background-color 220ms ease,
    box-shadow 220ms ease;
}

.finished-cover-card:hover {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 8%);
  background: rgb(255 255 255 / 2.5%);
  box-shadow:
    0 12px 28px -16px rgb(0 0 0 / 85%),
    inset 0 1px 0 rgb(255 255 255 / 6%);
}

.finished-cover-card.is-selected {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 15%);
  background: linear-gradient(180deg, rgb(255 255 255 / 6%), rgb(255 255 255 / 2.5%));
  box-shadow:
    0 14px 30px -14px rgb(0 0 0 / 90%),
    inset 0 1px 0 rgb(255 255 255 / 11%);
}

.finished-cover-card:hover .finished-stack-wrap.is-collection::before {
  transform: translateY(-2px);
  opacity: 0.95;
}

.finished-cover-card:hover .finished-stack-wrap.is-collection::after {
  transform: translateY(-1px);
}

.finished-cover-card .finished-cover-img {
  transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1);
}

.finished-cover-card:hover .finished-cover-img {
  transform: scale(1.03);
}

.finished-play-overlay {
  opacity: 0;
  transform: scale(0.92);
  transition:
    opacity 180ms ease,
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.finished-cover-card:hover .finished-play-overlay,
.finished-cover-card:focus-visible .finished-play-overlay {
  opacity: 1;
  transform: scale(1);
}

.finished-hover-action {
  opacity: 0;
  transition:
    opacity 160ms ease,
    background-color 160ms ease;
}

.finished-cover-card:hover .finished-hover-action,
.finished-cover-card.is-selected .finished-hover-action {
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  .finished-cover-card,
  .finished-cover-card:hover,
  .finished-cover-card.is-selected,
  .finished-cover-card .finished-cover-img,
  .finished-play-overlay,
  .finished-stack-wrap.is-collection::before,
  .finished-stack-wrap.is-collection::after {
    transform: none;
    transition: none;
  }
}
</style>
