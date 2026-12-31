<template>
  <TooltipProvider :delay-duration="200">
    <div class="h-full w-full overflow-x-hidden overflow-y-auto">
      <div class="flex min-h-full flex-col">
        <template v-if="hasAnyTasks">
          <div class="sticky top-0 z-20 bg-background/95 backdrop-blur-sm">
            <div class="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-2 pl-8 pr-6 pt-3">
              <div class="flex items-center">
                <button
                  v-for="(option, index) in filters"
                  :key="option.value"
                  type="button"
                  class="inline-flex h-8 cursor-pointer items-center gap-1.5 text-[13px] font-medium transition-colors duration-150"
                  :class="[
                    activeFilter === option.value ? 'text-primary' : 'text-faint hover:text-subtle',
                    index > 0 ? 'ml-5' : ''
                  ]"
                  :aria-pressed="activeFilter === option.value"
                  @click="activeFilter = option.value">
                  <component
                    :is="option.icon"
                    class="size-3.5 shrink-0"
                    aria-hidden="true" />
                  {{ option.label }}
                  <span
                    class="text-xs font-normal tabular-nums"
                    :class="activeFilter === option.value ? 'text-primary/80' : 'text-faint'">
                    {{ option.count }}
                  </span>
                </button>
              </div>

              <template v-if="totalSpeed > 0">
                <span class="h-3.5 w-px bg-border" />
                <span class="inline-flex items-center gap-1.5 text-xs text-subtle tabular-nums">
                  <ArrowDownIcon class="size-3.5 text-primary" />
                  {{ totalSpeedText }}
                </span>
              </template>

              <div class="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-subtle transition-colors duration-150 hover:bg-white/5 hover:text-foreground disabled:cursor-not-allowed disabled:text-faint/60 disabled:hover:bg-transparent"
                  :disabled="!canPauseAllDownloads"
                  @click="downloadStore.pauseAllDownloads()">
                  <PauseIcon class="size-3.5" />
                  全部暂停
                </button>
                <button
                  type="button"
                  class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-subtle transition-colors duration-150 hover:bg-white/5 hover:text-foreground disabled:cursor-not-allowed disabled:text-faint/60 disabled:hover:bg-transparent"
                  :disabled="!canResumeAllDownloads"
                  @click="downloadStore.resumeAllDownloads()">
                  <PlayIcon class="size-3.5" />
                  全部继续
                </button>
                <span class="mx-1.5 h-4 w-px bg-border" />
                <button
                  type="button"
                  class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-[#c96a6d] transition-colors duration-150 hover:bg-white/5 hover:text-destructive disabled:cursor-not-allowed disabled:text-faint/60 disabled:hover:bg-transparent"
                  :disabled="!hasHistory || clearingHistory"
                  @click="clearHistoryDialogOpen = true">
                  <Trash2Icon class="size-3.5" />
                  清空历史记录
                </button>
              </div>
            </div>

            <div class="px-6">
              <div
                class="grid h-9 grid-cols-[minmax(0,1.6fr)_minmax(150px,1fr)_72px_104px] items-center gap-4 border-b border-border px-2 text-xs text-faint">
                <div class="text-left">任务</div>
                <div class="text-left">进度</div>
                <div class="text-left">大小</div>
                <div class="text-right">操作</div>
              </div>
            </div>
          </div>

          <div class="flex-1 px-6 py-2">
            <div
              v-if="visibleItems.length === 0"
              class="flex h-64 flex-col items-center justify-center gap-2 text-faint">
              <InboxIcon class="size-7 text-faint/60" />
              <span class="text-[13px]">{{ emptyText }}</span>
            </div>
            <div
              v-else
              class="flex flex-col divide-y divide-border">
              <TaskItem
                v-for="item in visibleItems"
                :key="item.id"
                :item="item" />
            </div>
          </div>
        </template>

        <div
          v-else
          class="flex flex-1 flex-col items-center justify-center gap-2.5 text-faint">
          <InboxIcon class="size-7 text-faint/60" />
          <span class="text-[13px]">暂无任务</span>
          <span class="text-xs text-faint/70">开始下载或转换后，任务会显示在这里</span>
        </div>
      </div>
    </div>

    <AlertDialog v-model:open="clearHistoryDialogOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>清空历史记录</AlertDialogTitle>
          <AlertDialogDescription>
            将清除全部已完成、失败等历史记录，不会删除本地视频文件，也不会影响进行中的任务。此操作不可恢复。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="clearingHistory">取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            :disabled="clearingHistory"
            @click="confirmClearHistory">
            清空
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </TooltipProvider>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { computed, ref, watch } from 'vue'
import {
  ArrowDown as ArrowDownIcon,
  CircleAlert as CircleAlertIcon,
  CircleCheck as CircleCheckIcon,
  CirclePlay as CirclePlayIcon,
  Inbox as InboxIcon,
  ListTodo as ListTodoIcon,
  Pause as PauseIcon,
  Play as PlayIcon,
  Trash2 as Trash2Icon
} from '@lucide/vue'
import TaskItem from '@renderer/components/TaskItem.vue'
import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'
import { formatSpeed } from '@renderer/utils/media'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import { useUnifiedTasks, type TaskFilter } from './unified'

const downloadStore = useDownloadStore()
const convertStore = useConvertStore()
const { all, active, completed, failed } = useUnifiedTasks()

const activeFilter = ref<TaskFilter>('all')
const clearHistoryDialogOpen = ref(false)
const clearingHistory = ref(false)

const hasAnyTasks = computed(() => all.value.length > 0)
const hasHistory = computed(() => completed.value.length + failed.value.length > 0)

const filters = computed<{ value: TaskFilter; label: string; count: number; icon: Component }[]>(() => [
  { value: 'all', label: '全部', count: all.value.length, icon: ListTodoIcon },
  { value: 'active', label: '进行中', count: active.value.length, icon: CirclePlayIcon },
  { value: 'completed', label: '已完成', count: completed.value.length, icon: CircleCheckIcon },
  { value: 'failed', label: '失败', count: failed.value.length, icon: CircleAlertIcon }
])

const visibleItems = computed(() => {
  if (activeFilter.value === 'active') return active.value
  if (activeFilter.value === 'completed') return completed.value
  if (activeFilter.value === 'failed') return failed.value
  return all.value
})

const emptyText = computed(() => {
  if (activeFilter.value === 'active') return '暂无进行中的任务'
  if (activeFilter.value === 'completed') return '暂无已完成的任务'
  if (activeFilter.value === 'failed') return '暂无失败任务'
  return '暂无任务'
})

const totalSpeed = computed(() => downloadStore.totalSpeed)
const totalSpeedText = computed(() => formatSpeed(totalSpeed.value))
const canPauseAllDownloads = computed(() => downloadStore.canPauseAllDownloads)
const canResumeAllDownloads = computed(() => downloadStore.canResumeAllDownloads)

watch(hasAnyTasks, hasAny => {
  if (!hasAny) activeFilter.value = 'all'
})

const confirmClearHistory = async (): Promise<void> => {
  if (clearingHistory.value) return
  clearHistoryDialogOpen.value = false
  clearingHistory.value = true
  try {
    await Promise.all([downloadStore.clearFinishedHistory(), convertStore.clearFinishedHistory()])
    toastSuccess('历史记录已清空')
  } catch (error) {
    toastError(toErrorMessage(error))
  } finally {
    clearingHistory.value = false
  }
}
</script>
