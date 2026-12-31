<template>
  <aside
    ref="rootRef"
    class="h-full min-w-0 overflow-x-hidden overflow-y-auto border-r border-border bg-panel p-3"
    @scroll="onScroll">
    <div class="flex flex-col gap-2">
      <FolderRailItem
        v-for="folder in orderedFolders"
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
import { isDefaultFolder, isPrivateFolder } from '@renderer/utils/media'
import type { FavoriteFolder } from '@shared/types'
import { computed, ref } from 'vue'

const props = defineProps<{
  folders: FavoriteFolder[]
  selectedId?: number
  loadingMore?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', folder: FavoriteFolder): void
  (e: 'load-more'): void
}>()

const rootRef = ref<HTMLElement | null>(null)

/** 分组顺序：默认 → 私密 → 公开，组内保持原有顺序 */
const orderedFolders = computed<FavoriteFolder[]>(() => {
  const defaultFolders: FavoriteFolder[] = []
  const privateFolders: FavoriteFolder[] = []
  const publicFolders: FavoriteFolder[] = []
  for (const folder of props.folders) {
    if (isDefaultFolder(folder)) defaultFolders.push(folder)
    else if (isPrivateFolder(folder)) privateFolders.push(folder)
    else publicFolders.push(folder)
  }
  return [...defaultFolders, ...privateFolders, ...publicFolders]
})

const onScroll = (): void => {
  const el = rootRef.value
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) emit('load-more')
}
</script>
