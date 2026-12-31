<template>
  <div class="rounded-xl border border-border bg-card p-3 transition-colors duration-150 hover:border-white/12">
    <div class="flex items-center gap-4">
      <div class="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-muted">
        <BiliImage
          :src="cover"
          :local-path="localCoverPath"
          preset="thumb">
          <template #fallback>
            <TvIcon class="size-6 text-faint" />
          </template>
        </BiliImage>
        <span
          v-if="partBadge"
          class="absolute top-1.5 right-1.5 rounded-sm bg-black/65 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white/90">
          {{ partBadge }}
        </span>
        <div class="absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-sm bg-black/65">
          <component
            :is="kindIcon"
            class="size-3 text-white" />
        </div>
      </div>

      <div class="min-w-0 flex-1">
        <div class="truncate text-sm font-medium text-foreground">{{ title }}</div>
        <div
          v-if="upName || metaText"
          class="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-faint">
          <span
            v-if="upName"
            class="truncate">
            {{ upName }}
          </span>
          <span
            v-if="upName && metaText"
            class="shrink-0 text-faint/60">
            ·
          </span>
          <span
            v-if="metaText"
            class="min-w-0 truncate tabular-nums">
            {{ metaText }}
          </span>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <template v-if="item.kind === 'download'">
          <DownloadStatus
            v-if="lane === 'active'"
            :video="item.row.video"
            :page="item.row.page"
            :pages-total="item.row.pagesTotal"
            :folder-name="item.row.folderName" />
        </template>
        <div
          v-else-if="lane === 'active'"
          class="size-8 shrink-0 flex items-center justify-center rounded-full"
          :class="convertBadgeClass">
          <component
            :is="convertStatusIcon"
            class="size-4" />
        </div>
        <TaskCompleteActions
          v-if="lane === 'complete'"
          :delete-title="isDownload ? '删除下载任务？' : '删除转换任务？'"
          :delete-description="deleteDescription"
          :file-option-label="hasOutputFile ? '同时删除视频文件' : ''"
          :can-delete="isDownload || canDeleteConvert"
          :can-reveal="hasOutputFile"
          :can-play="isPlayable"
          @delete="handleDelete"
          @reveal="openFileLocation"
          @details="detailsOpen = true"
          @play="openTaskFile">
          <template #fail>
            <button
              v-if="canRetryDownload"
              type="button"
              aria-label="重试下载"
              title="重试下载"
              class="group flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/8"
              @click="retryDownload">
              <RotateCcwIcon class="size-4 text-subtle transition-colors duration-150 group-hover:text-foreground" />
            </button>
            <div
              v-else-if="isDownload"
              class="size-6 shrink-0 flex items-center justify-center rounded-full bg-white/4 text-faint">
              <CircleAlertIcon class="size-3.5" />
            </div>
            <div
              v-else
              class="size-6 shrink-0 flex items-center justify-center rounded-full"
              :class="convertBadgeClass">
              <component
                :is="convertStatusIcon"
                class="size-3.5" />
            </div>
          </template>
        </TaskCompleteActions>
      </div>
    </div>

    <TaskDetailsDrawer
      :title="isDownload ? '下载详情' : '文件详情'"
      :rows="detailRows"
      :open="detailsOpen"
      @close="detailsOpen = false" />
  </div>
</template>

<script setup lang="ts">
import {
  CircleAlert as CircleAlertIcon,
  CircleCheck as CircleCheckIcon,
  CirclePause as CirclePauseIcon,
  Download as DownloadIcon,
  FileOutput as FileOutputIcon,
  FileQuestion as FileQuestionIcon,
  Film as FilmIcon,
  Hourglass as HourglassIcon,
  Import as ImportIcon,
  PencilLine as PencilLineIcon,
  RotateCcw as RotateCcwIcon,
  SkipForward as SkipForwardIcon,
  Tv as TvIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import DownloadStatus from '@renderer/components/DownloadStatus.vue'
import TaskCompleteActions from '@renderer/components/TaskCompleteActions.vue'
import TaskDetailsDrawer from '@renderer/components/TaskDetailsDrawer.vue'
import { convertDetailRows, downloadDetailRows } from '@renderer/components/taskDetails'
import { openLocalPath, revealLocalPath } from '@renderer/utils/open-file'
import type { UnifiedTask } from '@renderer/pages/tasks/unified'
import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'
import { formatPartBadge } from '@shared/output-path'
import { computed, ref } from 'vue'

const props = defineProps<{
  item: UnifiedTask
  lane: 'active' | 'complete'
}>()

const downloadStore = useDownloadStore()
const convertStore = useConvertStore()
const detailsOpen = ref(false)

const isDownload = computed(() => props.item.kind === 'download')
const kindIcon = computed(() => (isDownload.value ? DownloadIcon : FilmIcon))

const cover = computed(() =>
  props.item.kind === 'download' ? props.item.row.video.cover : props.item.task.coverUrl || ''
)
const localCoverPath = computed(() => (props.item.kind === 'convert' ? props.item.task.coverPath || '' : ''))
const title = computed(() => (props.item.kind === 'download' ? props.item.row.video.title : props.item.task.title))
const upName = computed(() => {
  if (props.item.kind === 'download') return props.item.row.video.upper.name
  return props.item.task.uname || ''
})
const partBadge = computed(() => {
  if (props.item.kind !== 'download') return ''
  const row = props.item.row
  return formatPartBadge({
    title: row.video.title,
    part: row.page.part,
    page: row.page.page,
    pages: row.pagesTotal,
    kind: row.kind,
    ogvCategory: row.ogvCategory
  })
})
const metaText = computed(() => {
  if (props.item.kind === 'download') {
    const row = props.item.row
    const badge = partBadge.value
    const name = row.page.part?.trim() || ''
    const parts = [badge, name].filter((part, index, list) => {
      if (!part || part === title.value) return false
      return list.indexOf(part) === index
    })
    return parts.join(' ')
  }
  return props.item.task.bvid || ''
})

const downloadItem = computed(() => {
  if (props.item.kind !== 'download') {
    return { progress: 0, status: 'idle' as const, message: '', outputPath: '' }
  }
  return downloadStore.getItem(props.item.row.video.bvid, props.item.row.page.cid)
})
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

const isPlayable = computed(() => hasOutputFile.value)

const deleteDescription = computed(() => {
  if (!hasOutputFile.value) return '将移除该任务记录。'
  return isDownload.value
    ? '默认只移除该分P记录。勾选后才会删除下载的视频文件。'
    : '默认只移除该任务记录。勾选后才会删除生成的视频文件。'
})

const canDeleteConvert = computed(() => {
  if (props.item.kind !== 'convert') return false
  return props.item.task.id.startsWith('history:') || Boolean(props.item.task.outputPath)
})

const detailRows = computed(() => {
  if (props.item.kind === 'download') return downloadDetailRows(props.item.row, downloadItem.value)
  return convertDetailRows(props.item.task)
})

const convertBadgeClass = computed(() => {
  if (props.item.kind !== 'convert') return {}
  const status = props.item.task.status
  return {
    'border border-[#e0a458]/20 bg-[#e0a458]/10 text-[#e0a458]':
      status === 'importing' || status === 'writing' || status === 'skipped',
    'border border-[#7fb8e8]/20 bg-[#7fb8e8]/10 text-[#7fb8e8]': status === 'preprocess',
    'border border-[#6fca9f]/20 bg-[#6fca9f]/10 text-[#6fca9f]': status === 'success',
    'border border-destructive/25 bg-destructive/10 text-destructive': status === 'fail' || status === 'missing',
    'border border-border bg-white/4 text-faint':
      status === 'interrupted' || status === 'waiting' || status === 'scanned'
  }
})

const convertStatusIcon = computed(() => {
  if (props.item.kind !== 'convert') return HourglassIcon
  switch (props.item.task.status) {
    case 'importing':
      return ImportIcon
    case 'writing':
      return FileOutputIcon
    case 'preprocess':
      return PencilLineIcon
    case 'success':
      return CircleCheckIcon
    case 'fail':
      return CircleAlertIcon
    case 'skipped':
      return SkipForwardIcon
    case 'interrupted':
      return CirclePauseIcon
    case 'missing':
      return FileQuestionIcon
    default:
      return HourglassIcon
  }
})

const canRetryDownload = computed(() => {
  if (props.item.kind !== 'download') return false
  if (downloadItem.value.status === 'fail') return true
  const historyStatus = props.item.row.history?.status
  return historyStatus === 'failed' || historyStatus === 'interrupted' || historyStatus === 'cancelled'
})

const retryDownload = (): void => {
  if (props.item.kind !== 'download') return
  const row = props.item.row
  downloadStore.enqueuePart(row.video, row.folderName, row.page, row.pagesTotal, {
    kind: row.kind,
    epId: row.epId,
    ogvCategory: row.ogvCategory
  })
}

const handleDelete = async (deleteFile: boolean): Promise<void> => {
  if (props.item.kind === 'download') {
    await downloadStore.removeItem(props.item.row, deleteFile)
    return
  }
  await convertStore.removeItem(props.item.task, deleteFile)
}

const openFileLocation = async (): Promise<void> => {
  await revealLocalPath(outputTarget.value)
}

const openTaskFile = async (): Promise<void> => {
  await openLocalPath(outputTarget.value)
}
</script>
