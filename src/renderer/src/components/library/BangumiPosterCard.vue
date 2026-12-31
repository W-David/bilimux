<template>
  <button
    type="button"
    class="cv-poster-card flex w-full cursor-pointer flex-col gap-2 rounded-xl p-1.5 text-left transition-colors duration-200 hover:bg-white/4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
    @click="emit('select', item)">
    <div
      class="relative aspect-2/3 overflow-hidden rounded-lg bg-gray-900"
      :class="selected ? 'outline-2 outline-offset-2 outline-pink-400' : ''">
      <BiliImage
        :src="item.cover"
        preset="poster"
        :eager="eager">
        <template #fallback>
          <TvIcon class="size-8" />
        </template>
      </BiliImage>
      <span
        v-if="item.badge"
        class="absolute top-1.5 right-1.5 rounded-sm bg-sky-500 px-1 py-0.5 text-2xs text-white">
        {{ item.badge }}
      </span>
      <span
        v-if="item.newEpIndexShow"
        class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-1.5 pb-1.5 pt-6 text-right text-caption text-white/90">
        {{ item.newEpIndexShow }}
      </span>
    </div>
    <div class="min-w-0 px-0.5">
      <div
        class="line-clamp-1 text-sm font-medium"
        :class="selected ? 'text-pink-300' : 'text-[#f6f6f6]'">
        {{ item.title }}
      </div>
      <div class="mt-1 text-xs text-gray-500">{{ item.progress || '尚未观看' }}</div>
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
