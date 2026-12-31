<template>
  <button
    type="button"
    class="cv-poster-card flex w-full cursor-pointer flex-col gap-2 rounded-lg p-1.5 text-left transition-colors duration-150"
    :class="selected ? 'bg-white/4' : 'hover:bg-white/4'"
    @click="emit('select', item)">
    <div
      class="relative aspect-2/3 overflow-hidden rounded-lg bg-muted"
      :class="selected ? 'outline-2 outline-offset-2 outline-primary' : ''">
      <BiliImage
        :src="item.cover"
        preset="poster"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8 text-faint" />
        </template>
      </BiliImage>
      <span
        v-if="item.badge"
        class="absolute top-2 right-2 rounded-sm bg-black/65 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white/90">
        {{ item.badge }}
      </span>
      <span
        v-if="item.newEpIndexShow"
        class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 via-black/30 to-transparent px-2 pb-1.5 pt-7 text-right text-xs font-medium text-white/90">
        {{ item.newEpIndexShow }}
      </span>
    </div>
    <div class="min-w-0 px-0.5">
      <div
        class="line-clamp-1 text-sm font-medium"
        :class="selected ? 'text-foreground' : 'text-foreground/85'">
        {{ item.title }}
      </div>
      <div class="mt-1 text-xs text-faint">{{ item.progress || '尚未观看' }}</div>
    </div>
  </button>
</template>

<script setup lang="ts">
import { Tv as TvIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import type { BangumiFollowItem } from '@shared/types'

defineProps<{
  item: BangumiFollowItem
  selected?: boolean
  eager?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', item: BangumiFollowItem): void
}>()
</script>
