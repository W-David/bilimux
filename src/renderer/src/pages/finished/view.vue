<template>
  <div class="grid h-full min-h-0 min-w-0 grid-cols-[1fr_360px]">
    <!-- 左侧成片墙 -->
    <div class="flex min-h-0 min-w-0 flex-col overflow-hidden">
      <FinishedToolbar
        v-model:type-filter="typeFilter"
        :source="source"
        :works-count="visibleItems.length"
        :files-count="visibleFilesCount"
        :total-size="visibleTotalSize"
        :pending-count="convertStore.pendingCount"
        :syncing="cacheSyncing"
        @sync-cache="syncClientCache" />

      <!-- 同步客户端缓存进度条（仅本地缓存分区且进行中时展示） -->
      <div
        v-if="source === 'cache' && cacheSyncing"
        class="shrink-0 border-b border-border bg-card px-5 py-2.5">
        <div class="flex items-center justify-between gap-3 text-xs">
          <div class="flex min-w-0 items-center gap-2">
            <span class="size-2 shrink-0 animate-pulse rounded-full bg-success" />
            <span class="truncate text-foreground">{{ syncBannerText }}</span>
          </div>
          <button
            type="button"
            class="shrink-0 cursor-pointer whitespace-nowrap text-xs font-medium text-subtle transition-colors hover:text-foreground"
            @click="goTasks">
            查看任务进度 →
          </button>
        </div>
        <div class="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
          <div
            class="h-full rounded-full bg-primary transition-all duration-300"
            :style="{ width: `${syncProgressPercent}%` }" />
        </div>
      </div>

      <!-- 封面网格与空状态 -->
      <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4">
        <div
          v-if="!visibleItems.length"
          class="flex h-full min-h-72 flex-col items-center justify-center gap-3 text-center text-subtle">
          <component
            :is="emptyIcon"
            class="size-9 text-faint" />
          <div class="space-y-1">
            <p class="text-sm font-medium text-subtle">{{ emptyTitle }}</p>
            <p class="text-xs text-faint">{{ emptyHint }}</p>
          </div>
          <button
            v-if="isFilteredEmpty"
            type="button"
            class="mt-1 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            @click="resetFilters">
            重置筛选
          </button>
          <button
            v-else-if="source === 'download'"
            type="button"
            class="mt-1 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
            @click="goLibrary">
            前往片库
          </button>
          <button
            v-else
            type="button"
            class="mt-1 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="cacheSyncing"
            @click="syncClientCache">
            <RefreshCwIcon
              class="size-3.5"
              :class="cacheSyncing ? 'animate-spin' : ''" />
            同步客户端缓存
          </button>
        </div>

        <div
          v-else
          class="grid grid-cols-2 gap-x-3.5 gap-y-5 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5">
          <FinishedCoverCard
            v-for="(item, index) in visibleItems"
            :key="item.id"
            :item="item"
            :selected="item.id === selectedItem?.id"
            :eager="index < 12"
            @select="selectedId = item.id"
            @play="playItem(item)"
            @reveal="revealItem(item)" />
        </div>
      </div>
    </div>

    <!-- 右侧详情与分集面板 -->
    <aside class="min-h-0 overflow-hidden border-l border-border bg-panel">
      <FinishedDetailPanel
        :item="selectedItem"
        :source="source"
        @play="playPath"
        @reveal="revealPath"
        @delete="handleDelete" />
    </aside>
  </div>
</template>

<script setup lang="ts">
import {
  HardDrive as HardDriveIcon,
  RefreshCw as RefreshCwIcon,
  SearchX as SearchXIcon,
  SquarePlay as SquarePlayIcon
} from '@lucide/vue'
import FinishedCoverCard from '@renderer/components/finished/FinishedCoverCard.vue'
import FinishedDetailPanel from '@renderer/components/finished/FinishedDetailPanel.vue'
import FinishedToolbar from '@renderer/components/finished/FinishedToolbar.vue'
import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'
import { useFinishedStore } from '@renderer/store/finished'
import { openLocalPath, revealLocalPath } from '@renderer/utils/open-file'
import {
  buildFinishedCacheItems,
  buildFinishedDownloadItems,
  filterAndSortFinishedItems,
  type FinishedEpisode,
  type FinishedItem,
  type FinishedSource,
  type FinishedTypeFilter
} from '@shared/finished'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{
  source: FinishedSource
}>()

const router = useRouter()
const downloadStore = useDownloadStore()
const convertStore = useConvertStore()
const finishedStore = useFinishedStore()

const typeFilter = ref<FinishedTypeFilter>('all')
const selectedId = ref<string | null>(null)

const allItems = computed<FinishedItem[]>(() =>
  props.source === 'download'
    ? buildFinishedDownloadItems(downloadStore.history)
    : buildFinishedCacheItems(convertStore.entireList)
)

const visibleItems = computed(() =>
  filterAndSortFinishedItems(allItems.value, {
    typeFilter: typeFilter.value,
    search: finishedStore.searchQuery,
    sortBy: finishedStore.sortBy,
    sortDir: finishedStore.sortDir
  })
)

const visibleFilesCount = computed(() => visibleItems.value.reduce((sum, item) => sum + item.episodes.length, 0))
const visibleTotalSize = computed(() => visibleItems.value.reduce((sum, item) => sum + item.totalSize, 0))

const selectedItem = computed<FinishedItem | null>(() => {
  if (!visibleItems.value.length) return null
  return visibleItems.value.find(item => item.id === selectedId.value) ?? visibleItems.value[0]
})

watch(
  visibleItems,
  list => {
    if (!list.length) {
      selectedId.value = null
      return
    }
    if (!selectedId.value || !list.some(item => item.id === selectedId.value)) {
      selectedId.value = list[0].id
    }
  },
  { immediate: true }
)

const cacheSyncing = computed(() => convertStore.runStatus === 'scanning' || convertStore.runStatus === 'processing')

const syncProgressPercent = computed(() => {
  if (convertStore.runStatus === 'scanning') return 14
  const list = Array.from(convertStore.tasks.values())
  if (list.length === 0) return 22
  const sum = list.reduce((acc, task) => acc + Math.max(0, Math.min(100, task.progress)), 0)
  return Math.max(10, Math.round(sum / list.length))
})

const syncBannerText = computed(() => {
  if (convertStore.runStatus === 'scanning') {
    return '正在扫描 B 站客户端缓存目录…'
  }
  const list = Array.from(convertStore.tasks.values())
  const done = list.filter(task => task.finished || task.status === 'success' || task.status === 'skipped').length
  const active = list.find(
    task =>
      task.status === 'preprocess' ||
      task.status === 'importing' ||
      task.status === 'writing' ||
      task.status === 'waiting'
  )
  if (active) {
    return `正在合成客户端缓存 (${done}/${list.length})：${active.title}`
  }
  return `正在同步客户端缓存 (${done}/${list.length})…`
})

const isFilteredEmpty = computed(() => allItems.value.length > 0 && visibleItems.value.length === 0)
const emptyIcon = computed(() => {
  if (isFilteredEmpty.value) return SearchXIcon
  return props.source === 'download' ? SquarePlayIcon : HardDriveIcon
})
const emptyTitle = computed(() => {
  if (isFilteredEmpty.value) return '未找到匹配的成片'
  return props.source === 'download' ? '还没有已下载的成片' : '还没有已转换的缓存成片'
})
const emptyHint = computed(() => {
  if (isFilteredEmpty.value) return '可以尝试清空搜索词或切换类型筛选'
  return props.source === 'download'
    ? '在片库浏览收藏、追番或追剧并下载后，会出现在这里'
    : '点击下方按钮扫描并转换官方客户端缓存视频'
})

const resetFilters = (): void => {
  typeFilter.value = 'all'
  finishedStore.clearSearch()
}

const syncClientCache = (): void => {
  void convertStore.scanAndConvert()
}

const goLibrary = (): void => {
  void router.push({ name: 'library' })
}

const goTasks = (): void => {
  void router.push({ name: 'tasks' })
}

const playPath = async (outputPath: string): Promise<void> => {
  await openLocalPath(outputPath)
}

const revealPath = async (outputPath: string): Promise<void> => {
  await revealLocalPath(outputPath)
}

const playItem = (item: FinishedItem): void => {
  selectedId.value = item.id
  const first = item.episodes[0]
  if (first?.outputPath) void playPath(first.outputPath)
}

const revealItem = (item: FinishedItem): void => {
  const first = item.episodes[0]
  if (first?.outputPath) void revealPath(first.outputPath)
}

const handleDelete = async (payload: { episodes: FinishedEpisode[]; deleteFile: boolean }): Promise<void> => {
  if (props.source === 'download') {
    await downloadStore.removeRecords(
      payload.episodes.map(episode => ({ bvid: episode.bvid, cid: episode.cid ?? 0 })),
      payload.deleteFile
    )
    return
  }
  await convertStore.removeByBvids(
    payload.episodes.map(episode => episode.bvid),
    payload.deleteFile
  )
}
</script>
