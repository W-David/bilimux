<template>
  <TooltipProvider
    :delay-duration="150"
    :skip-delay-duration="250">
    <div
      class="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-background px-5 py-3">
      <!-- 类型筛选 -->
      <div class="flex flex-wrap items-center gap-1">
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          class="cursor-pointer whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150"
          :class="
            typeFilter === option.value
              ? 'border-white/14 bg-accent text-foreground'
              : 'border-transparent text-subtle hover:bg-card hover:text-foreground'
          "
          :aria-pressed="typeFilter === option.value"
          @click="emit('update:typeFilter', option.value)">
          {{ option.label }}
        </button>
      </div>

      <!-- 右侧：图标统计 + 排序胶囊 + 同步按钮 -->
      <div class="ml-auto flex flex-wrap items-center gap-2.5">
        <div
          class="inline-flex items-center gap-2.5 whitespace-nowrap text-xs tabular-nums"
          aria-label="成片统计">
          <Tooltip>
            <TooltipTrigger as-child>
              <span
                class="inline-flex cursor-default items-center gap-1 text-subtle transition-colors hover:text-foreground"
                tabindex="0"
                :aria-label="`${worksCount} 部作品`">
                <LayersIcon class="size-3.5 shrink-0 text-faint" />
                <span>{{ worksCount }}</span>
              </span>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side="bottom"
                :side-offset="8"
                class="pointer-events-none z-50 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-xl">
                {{ worksCount }} 部作品
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger as-child>
              <span
                class="inline-flex cursor-default items-center gap-1 text-subtle transition-colors hover:text-foreground"
                tabindex="0"
                :aria-label="`共 ${filesCount} 个本地文件`">
                <FilmIcon class="size-3.5 shrink-0 text-faint" />
                <span>{{ filesCount }}</span>
              </span>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side="bottom"
                :side-offset="8"
                class="pointer-events-none z-50 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-xl">
                共 {{ filesCount }} 个本地文件
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger as-child>
              <span
                class="inline-flex cursor-default items-center gap-1 text-subtle transition-colors hover:text-foreground"
                tabindex="0"
                :aria-label="`共占用 ${sizeText} 空间`">
                <HardDriveIcon class="size-3.5 shrink-0 text-faint" />
                <span>{{ sizeText }}</span>
              </span>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side="bottom"
                :side-offset="8"
                class="pointer-events-none z-50 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-xl">
                共占用 {{ sizeText }} 空间
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>
        </div>

        <span
          class="hidden h-3.5 w-px bg-border sm:inline-block"
          aria-hidden="true" />

        <!-- 排序胶囊：[降序/升序] | [时间] [名称] [体积] -->
        <div
          class="inline-flex items-center gap-0.5 rounded-lg border border-border bg-sidebar p-0.5"
          role="group"
          aria-label="排序方式">
          <Tooltip>
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-subtle transition-colors hover:bg-card hover:text-foreground"
                :aria-label="dirTooltip"
                @click="finishedStore.toggleSortDir()">
                <ArrowDownWideNarrowIcon
                  v-if="finishedStore.sortDir === 'desc'"
                  class="size-3.5" />
                <ArrowUpNarrowWideIcon
                  v-else
                  class="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side="bottom"
                :side-offset="8"
                class="pointer-events-none z-50 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-xl">
                {{ dirTooltip }}
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>

          <span
            class="mx-0.5 h-3.5 w-px bg-border"
            aria-hidden="true" />

          <Tooltip
            v-for="item in sortOptions"
            :key="item.value">
            <TooltipTrigger as-child>
              <button
                type="button"
                class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors"
                :class="
                  finishedStore.sortBy === item.value
                    ? 'bg-accent text-primary'
                    : 'text-faint hover:bg-card hover:text-foreground'
                "
                :aria-pressed="finishedStore.sortBy === item.value"
                :aria-label="item.label"
                @click="finishedStore.setSortBy(item.value)">
                <component
                  :is="item.icon"
                  class="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side="bottom"
                :align="item.value === 'size' ? 'end' : 'center'"
                :side-offset="8"
                class="pointer-events-none z-50 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-xl">
                {{ item.label }}
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>
        </div>

        <!-- 仅「本地缓存」分区展示「同步客户端缓存」按钮 -->
        <button
          v-if="source === 'cache'"
          type="button"
          class="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 active:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="syncing"
          @click="emit('sync-cache')">
          <RefreshCwIcon
            class="size-3.5 shrink-0"
            :class="syncing ? 'animate-spin' : ''" />
          <span>{{ syncing ? '同步中…' : '同步客户端缓存' }}</span>
          <span
            v-if="pendingCount > 0 && !syncing"
            class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-foreground/15 px-1 text-[11px] font-semibold leading-none tabular-nums">
            {{ pendingCount }}
          </span>
        </button>
      </div>
    </div>
  </TooltipProvider>
</template>

<script setup lang="ts">
import {
  ArrowDownWideNarrow as ArrowDownWideNarrowIcon,
  ArrowUpNarrowWide as ArrowUpNarrowWideIcon,
  CaseSensitive as CaseSensitiveIcon,
  Clock as ClockIcon,
  Database as DatabaseIcon,
  Film as FilmIcon,
  HardDrive as HardDriveIcon,
  Layers as LayersIcon,
  RefreshCw as RefreshCwIcon
} from '@lucide/vue'
import { Tooltip, TooltipProvider, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useFinishedStore } from '@renderer/store/finished'
import { formatFileSize } from '@renderer/utils/media'
import type { FinishedSortBy, FinishedSource, FinishedTypeFilter } from '@shared/finished'
import { TooltipContent, TooltipPortal } from 'reka-ui'
import { computed, type Component } from 'vue'

const props = defineProps<{
  source: FinishedSource
  typeFilter: FinishedTypeFilter
  worksCount: number
  filesCount: number
  totalSize: number
  pendingCount: number
  syncing: boolean
}>()

const emit = defineEmits<{
  'update:typeFilter': [value: FinishedTypeFilter]
  'sync-cache': []
}>()

const finishedStore = useFinishedStore()

const filterOptions = computed<{ value: FinishedTypeFilter; label: string }[]>(() =>
  props.source === 'download'
    ? [
        { value: 'all', label: '全部' },
        { value: 'single', label: '单视频' },
        { value: 'multi', label: '多 P 合集' },
        { value: 'ogv', label: '番剧 / 剧集' }
      ]
    : [
        { value: 'all', label: '全部' },
        { value: 'single', label: '单视频' },
        { value: 'multi', label: '合集' }
      ]
)

const sortOptions: { value: FinishedSortBy; label: string; icon: Component }[] = [
  { value: 'recent', label: '按完成时间排序', icon: ClockIcon },
  { value: 'title', label: '按名称排序', icon: CaseSensitiveIcon },
  { value: 'size', label: '按占用空间排序', icon: DatabaseIcon }
]

const sizeText = computed(() => formatFileSize(props.totalSize) || '0 B')

const dirTooltip = computed(() => {
  const by = finishedStore.sortBy
  const desc = finishedStore.sortDir === 'desc'
  if (by === 'recent') return desc ? '当前降序（最新在前）· 点击切换升序' : '当前升序（最早在前）· 点击切换降序'
  if (by === 'title') return desc ? '当前降序（Z → A）· 点击切换升序' : '当前升序（A → Z）· 点击切换降序'
  return desc ? '当前降序（从大到小）· 点击切换升序' : '当前升序（从小到大）· 点击切换降序'
})
</script>
