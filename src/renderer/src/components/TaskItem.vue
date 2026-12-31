<template>
  <div
    class="grid h-18 grid-cols-[minmax(0,1fr)_244px_84px_152px] items-center gap-4 border-b border-border px-1 transition-colors duration-150 hover:bg-white/3">
    <!-- 任务信息 -->
    <div class="flex min-w-0 items-center gap-3">
      <div class="relative h-12 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
        <BiliImage
          :src="cover"
          :local-path="localCoverPath"
          preset="thumb">
          <template #fallback>
            <TvIcon class="size-5 text-faint" />
          </template>
        </BiliImage>
      </div>
      <div class="min-w-0">
        <div
          class="truncate text-sm font-medium text-foreground"
          :title="title">
          {{ title }}
        </div>
        <div
          v-if="metaParts.length"
          class="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-faint">
          <span class="shrink-0 text-subtle">{{ isDownload ? '下载' : '转换' }}</span>
          <template
            v-for="(part, index) in metaParts"
            :key="index">
            <span class="shrink-0 text-faint/55">·</span>
            <span
              class="min-w-0 truncate"
              :class="{ 'tabular-nums': index === metaParts.length - 1 }">
              {{ part }}
            </span>
          </template>
        </div>
      </div>
    </div>

    <!-- 进度与状态 -->
    <div class="min-w-0">
      <div class="flex items-center justify-between gap-3 text-xs leading-4">
        <span
          class="inline-flex min-w-0 items-center gap-1.5"
          :class="statusTextClass">
          <span
            v-if="statusSpinner"
            class="size-3 shrink-0 animate-spin rounded-full border border-white/25 border-t-primary" />
          <component
            :is="statusIcon"
            v-else-if="statusIcon"
            class="size-3.5 shrink-0" />
          <span class="truncate">{{ statusText }}</span>
        </span>
        <span
          v-if="showPercent"
          class="shrink-0 text-subtle tabular-nums">
          {{ percent }}%
        </span>
      </div>
      <div
        v-if="showBar"
        class="mt-1.5 h-1 overflow-hidden rounded-sm bg-white/8">
        <div
          class="h-full rounded-sm transition-[width] duration-200"
          :class="barClass"
          :style="{ width: `${percent}%` }" />
      </div>
      <div
        v-if="subline"
        class="mt-1 truncate text-[11px] leading-4 tabular-nums"
        :class="sublineError ? 'text-[#c96a6d]' : 'text-faint'"
        :title="subline">
        {{ subline }}
      </div>
    </div>

    <!-- 大小 -->
    <div
      class="text-right text-xs tabular-nums"
      :class="sizeText ? 'text-subtle' : 'text-faint/60'">
      {{ sizeText || '—' }}
    </div>

    <!-- 操作 -->
    <div class="flex items-center justify-end gap-1">
      <button
        v-if="canPause"
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white/5 px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-white/8"
        @click="handlePause">
        <PauseIcon class="size-3.5" />
        暂停
      </button>
      <button
        v-else-if="canResume"
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white/5 px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-white/8"
        @click="handleResume">
        <PlayIcon class="size-3.5" />
        继续
      </button>
      <button
        v-else-if="canRetry"
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-primary/25 bg-primary/8 px-3 text-xs font-medium text-primary transition-colors duration-150 hover:bg-primary/12"
        @click="retryDownload">
        <RotateCcwIcon class="size-3.5" />
        重试
      </button>
      <button
        v-else-if="isPlayable"
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white/5 px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-white/8"
        @click="play">
        <PlayIcon class="size-3.5" />
        播放
      </button>

      <TaskIconButton
        v-if="canCancel"
        label="取消下载"
        :icon="XIcon"
        danger
        @click="openCancelDialog" />
      <TaskIconButton
        v-if="hasOutputFile"
        label="打开所在位置"
        :icon="FolderOpenIcon"
        @click="openFileLocation" />
      <TaskIconButton
        v-else-if="showDirectDelete"
        label="删除任务"
        :icon="Trash2Icon"
        danger
        @click="openDeleteDialog" />

      <TaskMoreMenu
        v-if="moreItems.length"
        :items="moreItems"
        @select="onMoreSelect" />
    </div>

    <TaskDetailsDrawer
      :title="isDownload ? '下载详情' : '文件详情'"
      :rows="detailRows"
      :open="detailsOpen"
      @close="detailsOpen = false" />

    <AlertDialog v-model:open="confirmOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ confirmTitle }}</AlertDialogTitle>
          <AlertDialogDescription>{{ confirmDescription }}</AlertDialogDescription>
        </AlertDialogHeader>
        <Field
          v-if="showDeleteFileOption"
          orientation="horizontal">
          <Checkbox
            :id="checkboxId"
            v-model="deleteFile" />
          <FieldLabel
            :for="checkboxId"
            class="font-normal">
            同时删除视频文件
          </FieldLabel>
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            @click="confirmAction">
            {{ confirmActionText }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { computed, ref, useId } from 'vue'
import {
  CircleAlert as CircleAlertIcon,
  CircleCheck as CircleCheckIcon,
  FolderOpen as FolderOpenIcon,
  Hourglass as HourglassIcon,
  Info as InfoIcon,
  Pause as PauseIcon,
  Play as PlayIcon,
  RotateCcw as RotateCcwIcon,
  Trash2 as Trash2Icon,
  Tv as TvIcon,
  X as XIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import TaskDetailsDrawer from '@renderer/components/TaskDetailsDrawer.vue'
import TaskIconButton from '@renderer/components/TaskIconButton.vue'
import TaskMoreMenu from '@renderer/components/TaskMoreMenu.vue'
import type { TaskMoreMenuItem } from '@renderer/components/taskMenu'
import { convertDetailRows, downloadDetailRows } from '@renderer/components/taskDetails'
import { emitter } from '@renderer/ipc'
import { isConvertActive, isConvertCompleted, isConvertFailed, type UnifiedTask } from '@renderer/pages/tasks/unified'
import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'
import {
  formatDuration,
  formatDurationMs,
  formatEta,
  formatFileSize,
  formatSpeed,
  formatTaskTime
} from '@renderer/utils/media'
import { openLocalPath, revealLocalPath } from '@renderer/utils/open-file'
import { formatPartBadge } from '@shared/output-path'

const props = defineProps<{
  item: UnifiedTask
}>()

const downloadStore = useDownloadStore()
const convertStore = useConvertStore()
const checkboxId = useId()

const detailsOpen = ref(false)
const confirmOpen = ref(false)
const confirmMode = ref<'delete' | 'cancel'>('delete')
const deleteFile = ref(false)

const isDownload = computed(() => props.item.kind === 'download')
const row = computed(() => (props.item.kind === 'download' ? props.item.row : null))
const task = computed(() => (props.item.kind === 'convert' ? props.item.task : null))

const downloadItem = computed(() => {
  if (props.item.kind !== 'download') {
    return { status: 'idle' as const, progress: 0, message: '', outputPath: '', received: 0, total: 0, speed: 0 }
  }
  return downloadStore.getItem(props.item.row.video.bvid, props.item.row.page.cid)
})

const cover = computed(() => (row.value ? row.value.video.cover : task.value?.coverUrl || ''))
const localCoverPath = computed(() => (props.item.kind === 'convert' ? props.item.task.coverPath || '' : ''))
const title = computed(() => (row.value ? row.value.video.title : task.value?.title || ''))
const upName = computed(() => (row.value ? row.value.video.upper.name : task.value?.uname || ''))
const historyStatus = computed(() => row.value?.history?.status ?? null)

const partBadge = computed(() => {
  if (!row.value) return ''
  const current = row.value
  return formatPartBadge({
    title: current.video.title,
    part: current.page.part,
    page: current.page.page,
    pages: current.pagesTotal,
    kind: current.kind,
    ogvCategory: current.ogvCategory
  })
})

const metaParts = computed<string[]>(() => {
  if (row.value) {
    const current = row.value
    const badge = partBadge.value
    const name = current.page.part?.trim() || ''
    const parts: string[] = []
    if (upName.value) parts.push(upName.value)
    if (badge && badge !== title.value) parts.push(badge)
    if (name && name !== badge && name !== title.value) parts.push(name)
    const duration = current.page.duration || current.video.duration
    if (duration > 0) parts.push(formatDuration(duration))
    return parts
  }
  if (!task.value) return []
  const parts: string[] = []
  if (task.value.uname) parts.push(task.value.uname)
  parts.push('缓存转 MP4')
  return parts
})

const downloadCategory = computed<'active' | 'completed' | 'failed' | 'none'>(() => {
  if (props.item.kind !== 'download') return 'none'
  const { bvid } = props.item.row.video
  const { cid } = props.item.row.page
  if (downloadStore.partLane(bvid, cid) === 'active') return 'active'
  if (downloadStore.isDownloadFailed(bvid, cid)) return 'failed'
  if (downloadStore.isDownloadCompleted(bvid, cid)) return 'completed'
  return 'none'
})

const convertState = computed<'active' | 'completed' | 'failed' | 'none'>(() => {
  if (props.item.kind !== 'convert') return 'none'
  if (isConvertActive(props.item.task)) return 'active'
  if (isConvertFailed(props.item.task)) return 'failed'
  if (isConvertCompleted(props.item.task)) return 'completed'
  return 'none'
})

const isCompletedState = computed(() =>
  isDownload.value ? downloadCategory.value === 'completed' : convertState.value === 'completed'
)
const isFailedState = computed(() =>
  isDownload.value ? downloadCategory.value === 'failed' : convertState.value === 'failed'
)
const isPaused = computed(() => isDownload.value && downloadItem.value.status === 'paused')
const isWaiting = computed(() =>
  isDownload.value
    ? downloadItem.value.status === 'waiting'
    : convertState.value === 'active' && task.value?.status === 'waiting'
)
const isMerging = computed(
  () =>
    isDownload.value &&
    (downloadItem.value.status === 'preprocess' ||
      downloadItem.value.status === 'importing' ||
      downloadItem.value.status === 'writing')
)

const statusText = computed(() => {
  if (isDownload.value) {
    const status = downloadItem.value.status
    if (status === 'waiting') return '等待中'
    if (status === 'downloading') return '下载中'
    if (status === 'paused') return '已暂停'
    if (status === 'preprocess' || status === 'importing' || status === 'writing') return '合成中 · MP4Box'
    if (downloadCategory.value === 'completed') return '已完成'
    if (historyStatus.value === 'interrupted') return '下载中断'
    if (historyStatus.value === 'cancelled') return '已取消'
    return '下载失败'
  }
  const current = task.value
  if (!current) return ''
  if (convertState.value === 'active') {
    if (current.status === 'waiting') return '等待中'
    if (current.status === 'preprocess') return '转换中 · 预处理'
    if (current.status === 'importing') return '转换中 · 导入'
    if (current.status === 'writing') return '转换中 · 写入'
  }
  if (convertState.value === 'completed') return current.status === 'skipped' ? '已跳过' : '已完成'
  if (current.status === 'interrupted') return '转换中断'
  return '转换失败'
})

const statusTone = computed<'active' | 'paused' | 'done' | 'failed'>(() => {
  if (isFailedState.value) return 'failed'
  if (isCompletedState.value) return 'done'
  if (isPaused.value) return 'paused'
  return 'active'
})

const statusTextClass = computed(() => {
  if (statusTone.value === 'failed') return 'text-destructive'
  if (statusTone.value === 'done') return 'text-[#4cc38a]'
  if (statusTone.value === 'paused') return 'text-subtle'
  return 'text-foreground'
})

const statusSpinner = computed(() => {
  if (isDownload.value) return isMerging.value
  return convertState.value === 'active' && task.value?.status !== 'waiting'
})

const statusIcon = computed<Component | undefined>(() => {
  if (statusTone.value === 'done') return CircleCheckIcon
  if (statusTone.value === 'failed') return CircleAlertIcon
  if (isWaiting.value) return HourglassIcon
  return undefined
})

const percent = computed(() => {
  if (isCompletedState.value) return 100
  const raw = isDownload.value ? downloadItem.value.progress : (task.value?.progress ?? 0)
  return Math.min(100, Math.max(0, Math.round(raw)))
})

const showPercent = computed(() => {
  if (isDownload.value) {
    return downloadCategory.value === 'active' || (isFailedState.value && percent.value > 0)
  }
  return convertState.value === 'active' || (convertState.value === 'failed' && percent.value > 0)
})

const showBar = computed(() => showPercent.value)

const barClass = computed(() => {
  if (isFailedState.value) return 'bg-destructive'
  if (isPaused.value) return 'bg-[rgba(148,163,184,.55)]'
  return 'bg-primary'
})

const subline = computed(() => {
  if (isDownload.value) {
    const live = downloadItem.value
    if (live.status === 'downloading') {
      const parts: string[] = []
      if (live.speed > 0) parts.push(formatSpeed(live.speed))
      if (live.speed > 0 && live.total > 0 && live.total >= live.received) {
        parts.push(`剩余 ${formatEta((live.total - live.received) / live.speed)}`)
      }
      return parts.join(' · ')
    }
    if (live.status === 'paused') {
      return live.received > 0 ? `已下载 ${formatFileSize(live.received)}` : ''
    }
    if (live.status === 'preprocess' || live.status === 'importing' || live.status === 'writing') {
      return '合成阶段不可暂停'
    }
    if (downloadCategory.value === 'completed') {
      return formatTaskTime(row.value?.history?.downloadedAt || row.value?.history?.updatedAt)
    }
    if (downloadCategory.value === 'failed') {
      if (historyStatus.value === 'interrupted') return '上次下载未完成，可重试'
      if (historyStatus.value === 'cancelled') return '任务已取消，可重新下载'
      if (live.message && live.message !== '上次下载失败') return live.message
      return '上次下载失败，可重试'
    }
    return ''
  }
  const current = task.value
  if (!current) return ''
  if (convertState.value === 'active') {
    if (current.status === 'preprocess') return '正在预处理缓存文件'
    if (current.status === 'importing') return '正在导入缓存分片'
    if (current.status === 'writing') return '正在用 MP4Box 写入文件'
    return ''
  }
  if (convertState.value === 'completed') {
    if (current.status === 'skipped') return current.message || '产物已存在，跳过合成'
    const parts = [formatTaskTime(current.completedAt || current.updatedAt)]
    if (current.durationMs != null) parts.push(`耗时 ${formatDurationMs(current.durationMs)}`)
    return parts.filter(Boolean).join(' · ')
  }
  if (convertState.value === 'failed') {
    return current.message || (current.status === 'interrupted' ? '上次转换被意外中断' : '转换失败')
  }
  return ''
})

const sublineError = computed(() => isFailedState.value)

const outputTarget = computed(() => {
  if (props.item.kind === 'download') {
    return downloadItem.value.outputPath || props.item.row.history?.outputPath || ''
  }
  return props.item.task.outputPath || props.item.task.filePath || ''
})

const hasOutputFile = computed(() => {
  if (!outputTarget.value) return false
  if (props.item.kind === 'download') {
    return (
      downloadItem.value.status === 'success' ||
      Boolean(props.item.row.history?.status === 'completed' && props.item.row.history.fileExists !== false)
    )
  }
  return (
    props.item.task.fileExists !== false &&
    (props.item.task.status === 'success' || props.item.task.status === 'skipped')
  )
})

const canDeleteConvert = computed(() => {
  if (props.item.kind !== 'convert') return false
  return props.item.task.id.startsWith('history:') || Boolean(props.item.task.outputPath)
})

const sizeText = computed(() => {
  if (isDownload.value) {
    const fileSize = row.value?.history?.fileSize ?? 0
    if (fileSize > 0) return formatFileSize(fileSize)
    return formatFileSize(downloadItem.value.total)
  }
  return formatFileSize(task.value?.fileSize)
})

const canPause = computed(
  () => isDownload.value && (downloadItem.value.status === 'waiting' || downloadItem.value.status === 'downloading')
)
const canResume = computed(() => isDownload.value && downloadItem.value.status === 'paused')
const canCancel = computed(
  () => isDownload.value && ['waiting', 'downloading', 'paused'].includes(downloadItem.value.status)
)
const canCancelMerging = computed(() => isDownload.value && isMerging.value)
const canRetry = computed(() => {
  if (!isDownload.value) return false
  if (downloadItem.value.status === 'success') return false
  if (downloadItem.value.status === 'fail') return true
  const status = historyStatus.value
  return status === 'failed' || status === 'interrupted' || status === 'cancelled'
})
const isPlayable = computed(() => hasOutputFile.value)
const showDirectDelete = computed(() => {
  if (!isFailedState.value) return false
  return isDownload.value || canDeleteConvert.value
})

const deleteDescription = computed(() => {
  if (!hasOutputFile.value) return '将移除该任务记录。'
  return isDownload.value
    ? '默认只移除该分P记录。勾选后才会删除下载的视频文件。'
    : '默认只移除该任务记录。勾选后才会删除生成的视频文件。'
})

const moreItems = computed<TaskMoreMenuItem[]>(() => {
  const list: TaskMoreMenuItem[] = [{ key: 'details', label: '查看详情', icon: InfoIcon }]
  if (isDownload.value && canCancelMerging.value) {
    list.push({ key: 'cancel', label: '取消下载', icon: XIcon, danger: true })
  } else if (isCompletedState.value && (isDownload.value || canDeleteConvert.value)) {
    list.push({ key: 'delete', label: '删除任务', icon: Trash2Icon, danger: true })
  }
  return list
})

const confirmTitle = computed(() => {
  if (confirmMode.value === 'cancel') return '取消下载？'
  return isDownload.value ? '删除下载任务？' : '删除转换任务？'
})
const confirmDescription = computed(() =>
  confirmMode.value === 'cancel'
    ? '将中止下载，删除缓存文件并移除该任务记录，此操作不可恢复。'
    : deleteDescription.value
)
const confirmActionText = computed(() => (confirmMode.value === 'cancel' ? '确认取消' : '删除'))
const showDeleteFileOption = computed(() => confirmMode.value === 'delete' && hasOutputFile.value)

const detailRows = computed(() => {
  if (props.item.kind === 'download') return downloadDetailRows(props.item.row, downloadItem.value)
  return convertDetailRows(props.item.task)
})

const taskKey = computed(() => {
  if (props.item.kind !== 'download') return null
  return { bvid: props.item.row.video.bvid, cid: props.item.row.page.cid }
})

const handlePause = (): void => {
  if (!taskKey.value) return
  emitter.invoke('download:pause', taskKey.value)
}

const handleResume = (): void => {
  if (!taskKey.value) return
  emitter.invoke('download:resume', taskKey.value)
  downloadItem.value.status = 'waiting'
  downloadItem.value.speed = 0
}

const retryDownload = (): void => {
  if (props.item.kind !== 'download') return
  const current = props.item.row
  downloadStore.enqueuePart(current.video, current.folderName, current.page, current.pagesTotal, {
    kind: current.kind,
    epId: current.epId,
    ogvCategory: current.ogvCategory
  })
}

const openDeleteDialog = (): void => {
  confirmMode.value = 'delete'
  deleteFile.value = false
  confirmOpen.value = true
}

const openCancelDialog = (): void => {
  confirmMode.value = 'cancel'
  deleteFile.value = false
  confirmOpen.value = true
}

const onMoreSelect = (key: string): void => {
  if (key === 'details') {
    detailsOpen.value = true
    return
  }
  if (key === 'delete') {
    openDeleteDialog()
    return
  }
  if (key === 'cancel') openCancelDialog()
}

const confirmAction = async (): Promise<void> => {
  confirmOpen.value = false
  if (confirmMode.value === 'cancel') {
    if (taskKey.value) emitter.invoke('download:cancel', taskKey.value)
    return
  }
  if (props.item.kind === 'download') {
    await downloadStore.removeItem(props.item.row, deleteFile.value)
    return
  }
  await convertStore.removeItem(props.item.task, deleteFile.value)
}

const openFileLocation = async (): Promise<void> => {
  await revealLocalPath(outputTarget.value)
}

const play = async (): Promise<void> => {
  await openLocalPath(outputTarget.value)
}
</script>
