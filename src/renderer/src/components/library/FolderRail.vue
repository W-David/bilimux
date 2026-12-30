<template>
  <aside
    ref="rootRef"
    class="h-full min-w-0 overflow-x-hidden overflow-y-auto border-r border-secondary bg-[#161616] p-4"
    @scroll="onScroll">
    <template
      v-for="(folder, index) in folders"
      :key="folder.id">
      <button
        type="button"
        class="relative mb-1 grid w-full grid-cols-[40px_1fr] items-center gap-3 rounded-lg border-l-2 p-2 text-left transition-all duration-200"
        :class="
          folder.id === selectedId ? 'border-l-pink-400! bg-pink-400/10' : 'border-l-transparent hover:bg-white/5'
        "
        @click="emit('select', folder)">
        <div class="size-10 overflow-hidden rounded-md bg-gray-900">
          <BiliImage
            :src="folder.cover"
            preset="avatar">
            <template #fallback>
              <FolderIcon class="size-4" />
            </template>
          </BiliImage>
        </div>
        <div class="min-w-0">
          <div
            class="flex min-w-0 items-center gap-1 text-xs"
            :class="folder.id === selectedId ? 'text-pink-300' : 'text-foreground'">
            <span class="truncate">{{ folder.title }}</span>
            <span
              v-if="isDefaultFolder(folder)"
              class="shrink-0 rounded border border-pink-400/25 bg-pink-400/15 px-1 text-3xs text-pink-300">
              默认
            </span>
            <span
              v-if="isPrivateFolder(folder)"
              class="shrink-0 rounded border border-white/10 px-1 text-3xs text-gray-400">
              私密
            </span>
          </div>
          <div class="mt-0.5 text-2xs text-gray-500">{{ folder.media_count }} 个内容</div>
        </div>
      </button>
      <div
        v-if="isDefaultFolder(folder) && index < folders.length - 1"
        role="separator"
        class="mx-2 my-2 h-px bg-white/10" />
    </template>
    <div
      v-if="loadingMore"
      class="px-2 py-2 text-center text-caption text-gray-500">
      加载更多…
    </div>
  </aside>
</template>

<script setup lang="ts">
import { Folder as FolderIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { isDefaultFolder, isPrivateFolder } from '@renderer/utils/media'
import type { FavoriteFolder } from '@shared/types'
import { ref } from 'vue'

defineProps<{
  folders: FavoriteFolder[]
  selectedId?: number
  loadingMore?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', folder: FavoriteFolder): void
  (e: 'load-more'): void
}>()

const rootRef = ref<HTMLElement | null>(null)

const onScroll = (): void => {
  const el = rootRef.value
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) emit('load-more')
}
</script>
