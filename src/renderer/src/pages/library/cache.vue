<template>
  <div class="relative h-full min-h-0 flex flex-col">
    <div
      v-if="showFilter"
      class="flex shrink-0 items-center justify-end px-4 py-5">
      <LibraryDownloadFilter v-model="filter" />
    </div>
    <div
      class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-20"
      :class="showFilter ? undefined : 'pt-4'">
      <LibraryGridSkeleton
        v-if="busy && !items.length"
        variant="video"
        :count="8" />
      <div
        v-else-if="!items.length"
        class="h-full flex flex-col items-center justify-center gap-3 text-gray-400">
        <HardDriveIcon class="size-10" />
        <span class="text-sm">{{ emptyCopy }}</span>
        <Button
          size="sm"
          variant="outline"
          :disabled="busy"
          @click="scanAndConvert">
          缓存扫描
        </Button>
      </div>
      <div
        v-else
        class="cache-video-grid">
        <div
          v-if="!visibleItems.length"
          class="col-span-full flex h-64 items-center justify-center text-sm text-gray-500">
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
    <Tooltip v-if="items.length">
      <TooltipTrigger as-child>
        <button
          type="button"
          class="absolute right-4 bottom-4 z-10 flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#2a2a2a] text-gray-200 shadow-lg shadow-black/40 transition-colors hover:bg-[#333] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 disabled:pointer-events-none disabled:opacity-60"
          :disabled="busy"
          aria-label="扫描并转换缓存"
          @click="scanAndConvert">
          <RefreshCwIcon
            class="size-5"
            :class="busy ? 'animate-spin' : ''" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="left">扫描并转换缓存</TooltipContent>
    </Tooltip>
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
import { convertStatusToCacheFilter, isCacheTaskVisible, matchesLibraryCacheFilter } from '@shared/library-filter'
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
