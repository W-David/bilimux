<template>
  <aside
    ref="rootRef"
    class="h-full min-w-0 overflow-x-hidden overflow-y-auto border-r border-border bg-panel p-3"
    @scroll="onScroll">
    <template
      v-for="(folder, index) in folders"
      :key="folder.id">
      <button
        type="button"
        class="relative mb-0.5 grid w-full grid-cols-[40px_1fr] items-center gap-3 rounded-xl border-l-2 p-2 text-left transition-colors duration-150"
        :class="folder.id === selectedId ? 'border-l-primary bg-white/5' : 'border-l-transparent hover:bg-white/4'"
        @click="emit('select', folder)">
        <div class="size-10 overflow-hidden rounded-sm bg-muted">
          <BiliImage
            :src="folder.cover"
            preset="avatar">
            <template #fallback>
              <FolderIcon class="size-4 text-faint" />
            </template>
          </BiliImage>
        </div>
        <div class="min-w-0">
          <div
            class="flex min-w-0 items-center gap-1.5 text-[13px]"
            :class="folder.id === selectedId ? 'text-foreground font-medium' : 'text-subtle'">
            <span class="truncate">{{ folder.title }}</span>
            <span
              v-if="isDefaultFolder(folder)"
              class="shrink-0 text-[11px] font-medium text-primary">
              默认
            </span>
            <span
              v-if="isPrivateFolder(folder)"
              class="shrink-0 text-[11px] text-faint">
              私密
            </span>
          </div>
          <div class="mt-0.5 text-xs text-faint tabular-nums">{{ folder.media_count }} 个内容</div>
        </div>
      </button>
      <div
        v-if="isDefaultFolder(folder) && index < folders.length - 1"
        role="separator"
        class="mx-2 my-2 h-px bg-border" />
    </template>
    <div
      v-if="loadingMore"
      class="px-2 py-2 text-center text-xs text-faint">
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
