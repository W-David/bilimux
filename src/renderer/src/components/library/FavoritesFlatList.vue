<template>
  <AccordionRoot
    type="multiple"
    :model-value="openIds"
    class="flex flex-col divide-y divide-border"
    @update:model-value="onOpenChange">
    <AccordionItem
      v-for="folder in orderedFolders"
      :key="folder.id"
      :value="String(folder.id)"
      class="folder-accordion-item">
      <AccordionHeader class="flex">
        <AccordionTrigger
          class="folder-accordion-trigger group flex min-w-0 flex-1 items-center gap-2 rounded-lg py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/15">
          <ChevronRightIcon class="folder-chevron size-3.5 shrink-0 text-faint transition-transform duration-200" />
          <span class="min-w-0 truncate text-[13px] font-medium text-foreground">{{ folder.title }}</span>
          <span
            class="inline-flex shrink-0 items-center gap-1 rounded-sm bg-white/6 px-1.5 py-0.5 text-[10px] leading-none text-faint">
            <component
              :is="groupIcon(folder)"
              class="size-2.5" />
            {{ groupLabel(folder) }}
          </span>
          <span class="shrink-0 text-xs text-faint tabular-nums">{{ folder.media_count }} 个视频</span>
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionContent class="folder-accordion-content overflow-hidden">
        <div class="pb-4 pt-1">
          <div v-if="state(folder).loading && !state(folder).items.length">
            <LibraryGridSkeleton
              variant="video"
              :count="4" />
          </div>
          <div
            v-else-if="state(folder).error"
            class="flex items-center gap-3 rounded-lg bg-white/3 px-3 py-3 text-xs text-faint">
            <span class="min-w-0 flex-1 truncate">{{ state(folder).error }}</span>
            <button
              type="button"
              class="shrink-0 cursor-pointer text-xs text-subtle transition-colors hover:text-foreground"
              @click="loadFolder(folder, false, true)">
              重试
            </button>
          </div>
          <div
            v-else-if="!visibleItems(folder).length"
            class="rounded-lg bg-white/3 px-3 py-6 text-center text-xs text-faint">
            {{ folder.media_count > 0 ? '该收藏夹没有可显示的视频' : '该收藏夹还没有内容' }}
          </div>
          <template v-else>
            <div class="library-video-grid">
              <VideoCoverCard
                v-for="(item, index) in visibleItems(folder)"
                :key="item.key"
                :video="item.video"
                :selected="item.key === selectedKey"
                :eager="index < 8"
                @select="emit('select', item)" />
            </div>
            <div
              v-if="state(folder).hasMore"
              class="mt-3 flex justify-center">
              <button
                type="button"
                class="inline-flex h-8 cursor-pointer items-center rounded-lg px-3 text-xs text-subtle transition-colors duration-150 hover:bg-white/5 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="state(folder).loadingMore"
                @click="loadFolder(folder, true, true)">
                {{ state(folder).loadingMore ? '加载中…' : '加载更多' }}
              </button>
            </div>
          </template>
        </div>
      </AccordionContent>
    </AccordionItem>
  </AccordionRoot>
</template>

<script setup lang="ts">
import { ChevronRight as ChevronRightIcon, Globe as GlobeIcon, Lock as LockIcon, Star as StarIcon } from '@lucide/vue'
import LibraryGridSkeleton from '@renderer/components/library/LibraryGridSkeleton.vue'
import VideoCoverCard from '@renderer/components/library/VideoCoverCard.vue'
import { fetchFolderVideoPage, VIDEO_PAGE_SIZE } from '@renderer/services/library'
import { isDefaultFolder, isPrivateFolder } from '@renderer/utils/media'
import { isInvalidFavoriteVideo } from '@shared/library-filter'
import type { CollectionMedia, FavoriteFolder } from '@shared/types'
import { computed, reactive, ref, watch } from 'vue'
import { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger } from 'reka-ui'

type FolderSectionState = {
  items: CollectionMedia[]
  pn: number
  hasMore: boolean
  loading: boolean
  loadingMore: boolean
  error: string
  loaded: boolean
  cacheKey: string
  epoch: number
}

type FolderSectionSnapshot = {
  items: CollectionMedia[]
  pn: number
  hasMore: boolean
  loaded: boolean
  cacheKey: string
}

const folderCache = new Map<string, FolderSectionSnapshot>()
const pending = new Map<string, Promise<void>>()
const queue: Array<() => void> = []
let running = 0
const MAX_CONCURRENT = 4

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = (): void => {
      running += 1
      task()
        .then(resolve, reject)
        .finally(() => {
          running -= 1
          queue.shift()?.()
        })
    }
    if (running < MAX_CONCURRENT) start()
    else queue.push(start)
  })
}

const props = withDefaults(
  defineProps<{
    folders: FavoriteFolder[]
    selectedKey?: string
    ignoreInvalidVideos?: boolean
    refreshToken?: number
  }>(),
  {
    selectedKey: '',
    ignoreInvalidVideos: false,
    refreshToken: 0
  }
)

const emit = defineEmits<{
  select: [item: CollectionMedia]
}>()

const sections = reactive<Record<string, FolderSectionState>>({})
const openIds = ref<string[]>([])
const seenFolderIds = new Set<number>()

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

const groupLabel = (folder: FavoriteFolder): string =>
  isDefaultFolder(folder) ? '默认' : isPrivateFolder(folder) ? '私密' : '公开'
const groupIcon = (folder: FavoriteFolder) =>
  isDefaultFolder(folder) ? StarIcon : isPrivateFolder(folder) ? LockIcon : GlobeIcon

const cacheKey = (folder: FavoriteFolder): string => `${folder.id}:${folder.media_count}:${folder.mtime ?? ''}`

function state(folder: FavoriteFolder): FolderSectionState {
  const key = cacheKey(folder)
  if (!sections[key]) {
    sections[key] = {
      items: [],
      pn: 0,
      hasMore: false,
      loading: false,
      loadingMore: false,
      error: '',
      loaded: false,
      cacheKey: key,
      epoch: 0
    }
  }
  return sections[key]
}

function visibleItems(folder: FavoriteFolder): CollectionMedia[] {
  const list = state(folder).items
  if (!props.ignoreInvalidVideos) return list
  return list.filter(item => !isInvalidFavoriteVideo(item.video))
}

function loadFolder(folder: FavoriteFolder, append: boolean, noCache = false): void {
  const current = state(folder)
  if (current.loading || current.loadingMore) return
  const key = cacheKey(folder)
  const page = append ? current.pn + 1 : 1
  const epoch = current.epoch
  const requestKey = `${key}:${page}:${append ? 'append' : 'replace'}:${epoch}`
  if (pending.has(requestKey)) return

  if (append) current.loadingMore = true
  else {
    current.loading = true
    current.error = ''
  }

  const task = enqueue(async () => {
    try {
      const result = await fetchFolderVideoPage(folder.id, page, VIDEO_PAGE_SIZE, { noCache })
      if (current.epoch !== epoch) return
      const nextItems = result.items.map(video => ({
        key: `${folder.id}:${video.bvid}`,
        video,
        folderName: folder.title,
        kind: 'ugc' as const
      }))
      const merged = append ? [...current.items, ...nextItems] : nextItems
      current.items = merged
      current.pn = page
      current.hasMore = result.hasMore
      current.loaded = true
      current.error = ''
      folderCache.set(key, {
        items: merged,
        pn: page,
        hasMore: result.hasMore,
        loaded: true,
        cacheKey: key
      })
    } catch (error) {
      if (current.epoch === epoch) {
        current.error = error instanceof Error ? error.message : String(error)
      }
    } finally {
      if (current.epoch === epoch) {
        current.loading = false
        current.loadingMore = false
      }
      pending.delete(requestKey)
    }
  })
  pending.set(requestKey, task)
}

const onOpenChange = (value: string[] | string | undefined): void => {
  openIds.value = Array.isArray(value) ? value : value ? [value] : []
}

function ensureLoaded(folder: FavoriteFolder, noCache = false): void {
  const current = state(folder)
  const key = cacheKey(folder)
  const cached = folderCache.get(key)
  if (cached) {
    current.items = cached.items
    current.pn = cached.pn
    current.hasMore = cached.hasMore
    current.loaded = true
    current.loading = false
    return
  }
  if (current.loaded || current.loading) return
  if (folder.media_count <= 0) {
    current.loaded = true
    current.hasMore = false
    current.items = []
    return
  }
  loadFolder(folder, false, noCache)
}

function loadOpenFolders(noCache = false): void {
  const opened = new Set(openIds.value)
  for (const folder of orderedFolders.value) {
    if (opened.has(String(folder.id))) ensureLoaded(folder, noCache)
  }
}

watch(
  orderedFolders,
  folders => {
    const folderIds = new Set(folders.map(folder => folder.id))
    for (const id of [...seenFolderIds]) {
      if (!folderIds.has(id)) seenFolderIds.delete(id)
    }
    openIds.value = openIds.value.filter(id => folderIds.has(Number(id)))
    const nextOpen = [...openIds.value]
    for (const folder of folders) {
      if (seenFolderIds.has(folder.id)) continue
      seenFolderIds.add(folder.id)
      // 默认收藏夹无论私密还是公开都默认展开；非默认的私密收藏夹默认收起
      if (isDefaultFolder(folder) || !isPrivateFolder(folder)) nextOpen.push(String(folder.id))
    }
    openIds.value = nextOpen
    loadOpenFolders()
  },
  { immediate: true }
)

watch(openIds, () => {
  loadOpenFolders()
})

watch(
  () => props.refreshToken,
  () => {
    folderCache.clear()
    for (const folder of orderedFolders.value) {
      const current = state(folder)
      current.epoch += 1
      current.items = []
      current.pn = 0
      current.hasMore = false
      current.loading = false
      current.loadingMore = false
      current.loaded = false
      current.error = ''
    }
    loadOpenFolders(true)
  }
)
</script>

<style scoped>
.folder-accordion-item:first-child .folder-accordion-trigger {
  padding-top: 0;
}

.folder-accordion-trigger[data-state='open'] .folder-chevron {
  transform: rotate(90deg);
}

.folder-accordion-content[data-state='open'] {
  animation: folder-accordion-down 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.folder-accordion-content[data-state='closed'] {
  animation: folder-accordion-up 180ms ease-in;
}

@keyframes folder-accordion-down {
  from {
    height: 0;
    opacity: 0;
  }
  to {
    height: var(--reka-accordion-content-height);
    opacity: 1;
  }
}

@keyframes folder-accordion-up {
  from {
    height: var(--reka-accordion-content-height);
    opacity: 1;
  }
  to {
    height: 0;
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .folder-accordion-content[data-state='open'],
  .folder-accordion-content[data-state='closed'] {
    animation: none;
  }

  .folder-chevron {
    transition: none;
  }
}
</style>
