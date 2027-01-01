<template>
  <button
    type="button"
    class="cv-poster-card bangumi-poster-card flex w-full cursor-pointer flex-col gap-2 rounded-xl p-2 text-left"
    :class="selected ? 'is-selected' : ''"
    v-bind="hoverPrefetchHandlers"
    @click="emit('select', item)">
    <div class="relative aspect-2/3 overflow-hidden rounded-sm bg-muted">
      <BiliImage
        :src="item.cover"
        preset="poster"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8 text-faint" />
        </template>
      </BiliImage>
      <div class="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 cover-bottom-scrim" />
      <BangumiBadge
        v-if="item.badge"
        :badge="item.badge"
        class="absolute top-1.5 right-0 z-10" />
      <span
        v-if="item.newEpIndexShow"
        class="absolute inset-x-0 bottom-0 px-2 pb-1.5 text-right text-[10px] font-medium text-white/90">
        {{ item.newEpIndexShow }}
      </span>
    </div>
    <div class="min-w-0 px-0.5">
      <div
        class="line-clamp-1 text-[13px] font-medium"
        :class="selected ? 'text-primary' : 'text-foreground/85'">
        {{ item.title }}
      </div>
      <div class="mt-1 flex items-center justify-between gap-2 text-[11px] text-faint">
        <span class="truncate">{{ item.progress || '尚未观看' }}</span>
        <span
          v-if="item.isFinish === 1"
          class="shrink-0 rounded-sm bg-white/6 px-1 py-0.5 text-[10px] leading-none text-subtle">
          已完结
        </span>
      </div>
    </div>
  </button>
</template>

<script setup lang="ts">
import { Tv as TvIcon } from '@lucide/vue'
import BangumiBadge from '@renderer/components/library/BangumiBadge.vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { useHoverPrefetch } from '@renderer/composables/useHoverPrefetch'
import { prefetchBangumiOnHover } from '@renderer/services/libraryPrefetch'
import type { BangumiFollowItem } from '@shared/types'

const props = defineProps<{
  item: BangumiFollowItem
  selected?: boolean
  eager?: boolean
}>()

const { handlers: hoverPrefetchHandlers } = useHoverPrefetch(() => prefetchBangumiOnHover(props.item))

const emit = defineEmits<{
  (e: 'select', item: BangumiFollowItem): void
}>()
</script>

<style scoped>
.bangumi-poster-card {
  border: 1px solid transparent;
  transform: translateY(0);
  transition:
    transform 340ms cubic-bezier(0.25, 0.8, 0.25, 1),
    border-color 240ms ease,
    box-shadow 240ms ease,
    color 180ms ease;
  will-change: transform;
}

.bangumi-poster-card:hover,
.bangumi-poster-card.is-selected {
  transition:
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1),
    border-color 200ms ease,
    box-shadow 200ms ease,
    color 180ms ease;
}

.bangumi-poster-card:hover {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 7%);
  box-shadow:
    0 10px 24px -14px rgb(0 0 0 / 85%),
    inset 0 1px 0 rgb(255 255 255 / 5%);
}

.bangumi-poster-card.is-selected {
  transform: translateY(-2px);
  border-color: rgb(255 255 255 / 11%);
  background: linear-gradient(180deg, rgb(255 255 255 / 5%), rgb(255 255 255 / 2.5%));
  box-shadow:
    0 12px 28px -14px rgb(0 0 0 / 90%),
    0 2px 6px rgb(0 0 0 / 30%),
    inset 0 1px 0 rgb(255 255 255 / 9%);
}
@media (prefers-reduced-motion: reduce) {
  .bangumi-poster-card,
  .bangumi-poster-card:hover,
  .bangumi-poster-card.is-selected {
    transform: none;
  }
}
</style>
