<template>
  <div class="relative h-full min-h-0 flex flex-col">
    <div
      v-if="showToolbar"
      class="flex shrink-0 items-center justify-between gap-3 pb-1 pl-6 pr-4 pt-4">
      <LibraryDownloadFilter
        v-if="showFilter"
        v-model="filter"
        :counts="filterCounts" />
      <button
        v-if="items.length"
        type="button"
        class="ml-auto inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-sidebar/90 px-3.5 text-xs font-medium text-subtle transition-colors duration-150 hover:bg-sidebar hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="busy"
        @click="scanAndConvert">
        <RefreshCwIcon
          class="size-3.5"
          :class="busy ? 'animate-spin' : ''" />
        缓存扫描
      </button>
    </div>
    <div
      class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4"
      :class="showToolbar ? 'pt-2' : 'pt-4'">
      <LibraryGridSkeleton
        v-if="busy && !items.length"
        variant="cache"
        :count="8" />
      <div
        v-else-if="!items.length"
        class="h-full flex flex-col items-center justify-center gap-3 text-subtle">
        <HardDriveIcon class="size-8 text-faint" />
        <span class="text-sm">{{ emptyCopy }}</span>
        <button
          type="button"
          class="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-sidebar/90 px-3.5 text-xs font-medium text-subtle transition-colors duration-150 hover:bg-sidebar hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="busy"
          @click="scanAndConvert">
          <RefreshCwIcon
            class="size-3.5"
            :class="busy ? 'animate-spin' : ''" />
          缓存扫描
        </button>
      </div>
      <div
        v-else
        class="cache-video-grid">
        <div
          v-if="!visibleItems.length"
          class="col-span-full flex h-64 items-center justify-center text-sm text-faint">
          没有符合筛选条件的内容
        </div>
        <CacheCoverCard
          v-for="(item, index) in visibleItems"
          :key="item.id"
          :task="item"
          :busy="busy"
          :eager="index < 12"
          @play="playTask(item)"
          @convert="convertTask(item)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { HardDrive as HardDriveIcon, RefreshCcwDot as RefreshCwIcon } from '@lucide/vue'
import CacheCoverCard from '@renderer/components/library/CacheCoverCard.vue'
import LibraryDownloadFilter from '@renderer/components/library/LibraryDownloadFilter.vue'
import LibraryGridSkeleton from '@renderer/components/library/LibraryGridSkeleton.vue'
import { useLibraryCacheFilter } from '@renderer/composables/useLibraryCacheFilter'
import { useConvertStore } from '@renderer/store/convert'
import type { ConvertTask } from '@renderer/types/convert'
import { openLocalPath } from '@renderer/utils/open-file'
import {
  convertStatusToCacheFilter,
  isCacheTaskVisible,
  matchesLibraryCacheFilter,
  type LibraryCacheFilter
} from '@shared/library-filter'
import { computed } from 'vue'

const convertStore = useConvertStore()
const { filter } = useLibraryCacheFilter()
const items = computed(() => convertStore.entireList.filter(isCacheTaskVisible))
const busy = computed(() => convertStore.runStatus === 'scanning' || convertStore.runStatus === 'processing')
const visibleItems = computed(() =>
  items.value.filter(item =>
    matchesLibraryCacheFilter(filter.value, convertStatusToCacheFilter(item.status, item.fileExists))
  )
)
const showFilter = computed(() => items.value.length > 0 || filter.value !== 'all')
const filterCounts = computed<Record<LibraryCacheFilter, number>>(() => {
  const counts: Record<LibraryCacheFilter, number> = { all: items.value.length, downloaded: 0, undownloaded: 0 }
  for (const item of items.value) {
    counts[convertStatusToCacheFilter(item.status, item.fileExists)] += 1
  }
  return counts
})
const showToolbar = computed(() => showFilter.value || items.value.length > 0)
const emptyCopy = computed(() => (convertStore.hasScanned ? '缓存目录里没有可显示的视频' : '还没有扫描过客户端缓存'))

const scanAndConvert = (): void => {
  void convertStore.scanAndConvert()
}

const playTask = async (task: ConvertTask): Promise<void> => {
  await openLocalPath(task.outputPath || '')
}

const convertTask = (task: ConvertTask): void => {
  void convertStore.start(task.bvid)
}
</script>
