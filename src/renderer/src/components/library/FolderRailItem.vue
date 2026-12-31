<template>
  <button
    type="button"
    class="group relative flex w-full min-w-0 flex-col gap-1.5 rounded-xl p-1.5 text-left transition-colors duration-150"
    :class="selected ? 'bg-white/5' : 'hover:bg-white/4'"
    :aria-pressed="selected"
    @click="emit('select', folder)">
    <div class="relative aspect-[4/3] w-full">
      <div
        v-if="covers.length > 2"
        class="absolute inset-0 overflow-hidden rounded-md border border-white/10 bg-muted opacity-60 transition-transform duration-200 ease-out -rotate-[7deg] group-hover:-translate-x-0.5 group-hover:-rotate-[10deg]">
        <BiliImage
          :src="covers[2]"
          preset="card"
          alt="" />
      </div>
      <div
        v-if="covers.length > 1"
        class="absolute inset-0 overflow-hidden rounded-md border border-white/10 bg-muted opacity-80 transition-transform duration-200 ease-out rotate-[5deg] group-hover:translate-x-0.5 group-hover:rotate-[8deg]">
        <BiliImage
          :src="covers[1]"
          preset="card"
          alt="" />
      </div>
      <div
        class="absolute inset-0 overflow-hidden rounded-md bg-muted transition-shadow duration-150"
        :class="selected ? 'ring-2 ring-primary' : 'ring-1 ring-white/10'">
        <BiliImage
          v-if="frontCover"
          :src="frontCover"
          preset="card"
          alt="">
          <template #fallback>
            <FolderIcon class="size-5 text-faint" />
          </template>
        </BiliImage>
        <div
          v-else
          class="flex h-full w-full items-center justify-center">
          <FolderIcon class="size-5 text-faint" />
        </div>
      </div>
    </div>
    <div class="min-w-0 px-0.5 pb-0.5">
      <span
        class="block truncate text-[13px] leading-4 transition-colors duration-150"
        :class="selected ? 'font-medium text-foreground' : 'text-subtle group-hover:text-foreground'">
        {{ folder.title }}
      </span>
    </div>
  </button>
</template>

<script setup lang="ts">
import { Folder as FolderIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { useFolderCovers } from '@renderer/composables/useFolderCovers'
import type { FavoriteFolder } from '@shared/types'
import { computed } from 'vue'

const props = defineProps<{
  folder: FavoriteFolder
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', folder: FavoriteFolder): void
}>()

const covers = useFolderCovers(() => props.folder)
const frontCover = computed(() => covers.value[0] || props.folder.cover || '')
</script>
