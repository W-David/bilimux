<template>
  <aside
    ref="rootRef"
    class="h-full min-w-0 overflow-x-hidden overflow-y-auto border-r border-border bg-panel p-3"
    @scroll="onScroll">
    <div class="grid grid-cols-2 gap-x-2 gap-y-2.5">
      <FolderRailItem
        v-for="folder in folders"
        :key="folder.id"
        :folder="folder"
        :selected="folder.id === selectedId"
        @select="emit('select', $event)" />
    </div>
    <div
      v-if="loadingMore"
      class="px-2 py-2 text-center text-xs text-faint">
      加载更多…
    </div>
  </aside>
</template>

<script setup lang="ts">
import FolderRailItem from '@renderer/components/library/FolderRailItem.vue'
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
