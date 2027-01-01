<template>
  <div
    class="select-none border-b border-border px-2 py-3"
    @dblclick="onCardDoubleClick">
    <!-- 主体：封面与任务信息 -->
    <div class="flex min-w-0 items-stretch gap-4">
      <div class="relative h-[90px] w-40 shrink-0 overflow-hidden rounded-sm bg-muted">
        <BiliImage
          :src="cover"
          :local-path="localCoverPath"
          preset="card">
          <template #fallback>
            <TvIcon class="size-5 text-faint" />
          </template>
        </BiliImage>
        <div class="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 cover-bottom-scrim" />
        <span
          v-if="sizeText"
          class="absolute right-2 bottom-1.5 inline-flex items-center gap-1 text-[10px] font-medium leading-none text-white/90 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]"
          :title="sizeText">
          <HardDriveIcon class="size-3 shrink-0 text-white/75" />
          {{ sizeText }}
        </span>
      </div>
      <div class="flex min-w-0 flex-1 flex-col justify-between">
        <div class="flex min-w-0 items-center gap-3">
          <div
            class="min-w-0 flex-1 truncate text-[13px] font-medium leading-[18px] text-foreground"
            :title="title">
            {{ title }}
          </div>
          <TaskActionButton
            label="详情"
            :icon="InfoIcon"
            @click="detailsOpen = true" />
        </div>
        <div class="flex min-w-0 items-center gap-1.5 text-[11px] leading-4 text-faint">
          <template v-if="displayUpName || secondaryParts.length">
            <span
              v-if="displayUpName"
              class="inline-flex shrink-0 items-center gap-1.5 text-subtle">
              <UserAvatar
                :src="upFace"
                size="xs" />
              {{ displayUpName }}
            </span>
            <template
              v-for="(part, index) in secondaryParts"
              :key="index">
              <span
                v-if="displayUpName || index > 0"
                class="shrink-0 text-faint/35">
                ·
              </span>
              <span class="shrink-0">{{ part }}</span>
            </template>
          </template>
          <span v-else>—</span>
        </div>
        <div class="flex min-w-0 items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-1.5 text-[11px] leading-4 text-faint">
            <DownloadIcon
              v-if="isDownload"
              class="size-3 shrink-0" />
            <span
              class="min-w-0 truncate tabular-nums"
              :title="infoText">
              {{ infoText }}
            </span>
          </div>
          <div class="flex shrink-0 items-center justify-end gap-1">
            <Tooltip v-if="!isCompletedState">
              <TooltipTrigger as-child>
                <button
                  v-if="canPause || canResume"
                  type="button"
                  :aria-label="statusActionLabel"
                  class="mr-1 shrink-0 cursor-pointer rounded-full transition-opacity duration-150 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
                  @click="onStatusAction">
                  <TaskStatusCapsule
                    :state-key="statusView.stateKey"
                    :label="statusView.label"
                    :detail="statusView.detail"
                    :percent="statusView.percent"
                    :tone="statusView.tone"
                    :icon="statusView.icon"
                    :busy="statusView.busy" />
                </button>
                <div
                  v-else
                  class="mr-1 shrink-0">
                  <TaskStatusCapsule
                    :state-key="statusView.stateKey"
                    :label="statusView.label"
                    :detail="statusView.detail"
                    :percent="statusView.percent"
                    :tone="statusView.tone"
                    :icon="statusView.icon"
                    :busy="statusView.busy" />
                </div>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                :side-offset="6"
                class="max-w-64 whitespace-normal break-words">
                {{ statusTooltip }}
              </TooltipContent>
            </Tooltip>
            <TaskActionButton
              v-if="isPlayable"
              label="播放"
              :icon="PlayIcon"
              show-label
              @click="play" />

            <TaskActionButton
              v-if="canCancel || canCancelMerging"
              label="取消下载"
              :icon="XIcon"
              danger
              @click="openCancelDialog" />
            <TaskActionButton
              v-else-if="canDeleteTask"
              label="删除"
              :icon="Trash2Icon"
              danger
              @click="openDeleteDialog" />
            <TaskActionButton
              v-else
              label="暂不可取消"
              :icon="XIcon"
              disabled />
          </div>
        </div>
      </div>
    </div>

    <TaskDetailsDrawer
      :title="isDownload ? '下载详情' : '文件详情'"
      :rows="detailRows"
      :open="detailsOpen"
      :folder-path="hasOutputFile ? outputTarget : ''"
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
import { computed, ref, useId, watch } from 'vue'
import {
  AlertTriangle as AlertTriangleIcon,
  CircleCheck as CircleCheckIcon,
  CirclePause as CirclePauseIcon,
  Clock as ClockIcon,
  Download as DownloadIcon,
  HardDrive as HardDriveIcon,
  Info as InfoIcon,
  Play as PlayIcon,
  Trash2 as Trash2Icon,
  Tv as TvIcon,
  X as XIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import UserAvatar from '@renderer/components/UserAvatar.vue'
import TaskActionButton from '@renderer/components/TaskActionButton.vue'
import TaskDetailsDrawer from '@renderer/components/TaskDetailsDrawer.vue'
import TaskStatusCapsule from '@renderer/components/TaskStatusCapsule.vue'
import { convertDetailRows, downloadDetailRows } from '@renderer/components/taskDetails'
import { emitter } from '@renderer/ipc'
import { isConvertActive, isConvertCompleted, isConvertFailed, type UnifiedTask } from '@renderer/pages/tasks/unified'
import { useConvertStore } from '@renderer/store/convert'
import { getVideoMeta } from '@renderer/services/videoMeta'
import { useDownloadStore } from '@renderer/store/download'
import { formatDuration, formatDurationMs, formatFileSize, formatTaskTime } from '@renderer/utils/media'
import { openLocalPath } from '@renderer/utils/open-file'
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
const rowUpFace = computed(() => (row.value ? row.value.video.upper.face : ''))
const upFace = computed(() => rowUpFace.value || task.value?.unameFace || '')
const remoteMeta = ref({ uname: '' })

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

const bvid = computed(() => (row.value ? row.value.video.bvid : task.value?.bvid || ''))
const displayUpName = computed(() => upName.value || remoteMeta.value.uname)

watch(
  bvid,
  async (currentBvid, previousBvid) => {
    if (previousBvid && previousBvid !== currentBvid) remoteMeta.value = { uname: '' }
    if (!currentBvid || upName.value) return
    const meta = await getVideoMeta(currentBvid)
    if (!meta || bvid.value !== currentBvid) return
    remoteMeta.value = { uname: meta.uname }
  },
  { immediate: true }
)

const secondaryParts = computed<string[]>(() => {
  if (row.value) {
    const current = row.value
    const badge = partBadge.value
    const name = current.page.part?.trim() || ''
    const parts: string[] = []
    if (badge && badge !== title.value) parts.push(badge)
    if (name && name !== badge && name !== title.value) parts.push(name)
    const duration = current.page.duration || current.video.duration
    if (duration > 0) parts.push(formatDuration(duration))
    return parts
  }
  if (!task.value) return []
  const parts: string[] = []
  const group = task.value.groupTitle?.trim()
  if (group) parts.push(group)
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
const isMerging = computed(
  () =>
    isDownload.value &&
    (downloadItem.value.status === 'preprocess' ||
      downloadItem.value.status === 'importing' ||
      downloadItem.value.status === 'writing')
)

type TaskStatusTone = 'active' | 'paused' | 'success' | 'danger' | 'muted'

type TaskStatusView = {
  stateKey: string
  label: string
  detail: string
  percent: number | null
  tone: TaskStatusTone
  icon?: Component
  busy: boolean
}

const clampProgress = (value: number): number => Math.min(100, Math.max(0, Math.round(value)))

const statusView = computed<TaskStatusView>(() => {
  if (isDownload.value) {
    const live = downloadItem.value
    if (live.status === 'waiting') {
      return {
        stateKey: 'download-waiting',
        label: '等待中',
        detail: '',
        percent: null,
        tone: 'muted',
        icon: ClockIcon,
        busy: false
      }
    }
    if (live.status === 'paused') {
      const pct = clampProgress(live.progress)
      return {
        stateKey: 'download-paused',
        label: `${pct}%`,
        detail: '',
        percent: pct,
        tone: 'paused',
        icon: CirclePauseIcon,
        busy: false
      }
    }
    if (live.status === 'downloading') {
      const pct = clampProgress(live.progress)
      return {
        stateKey: 'download-downloading',
        label: `${pct}%`,
        detail: '',
        percent: pct,
        tone: 'active',
        busy: false
      }
    }
    // 下载流完成后的合成阶段统一显示为「转换中」
    if (live.status === 'preprocess' || live.status === 'importing' || live.status === 'writing') {
      return {
        stateKey: 'download-converting',
        label: '转换中',
        detail: '',
        percent: null,
        tone: 'active',
        busy: true
      }
    }
    if (downloadCategory.value === 'completed') {
      return {
        stateKey: 'download-completed',
        label: '已完成',
        detail: '',
        percent: null,
        tone: 'success',
        icon: CircleCheckIcon,
        busy: false
      }
    }
    // 下载失败 / 中断 / 旧记录中的取消统一归为失败终态
    return {
      stateKey: 'download-failed',
      label: '下载失败',
      detail: '',
      percent: null,
      tone: 'danger',
      icon: AlertTriangleIcon,
      busy: false
    }
  }

  const current = task.value
  if (!current) {
    return { stateKey: 'unknown', label: '', detail: '', percent: null, tone: 'muted', busy: false }
  }
  if (convertState.value === 'active') {
    if (current.status === 'waiting') {
      return {
        stateKey: 'convert-waiting',
        label: '等待中',
        detail: '',
        percent: null,
        tone: 'muted',
        icon: ClockIcon,
        busy: false
      }
    }
    // 预处理、导入、写入等所有转换阶段统一显示为「转换中」
    return {
      stateKey: 'convert-active',
      label: '转换中',
      detail: '',
      percent: null,
      tone: 'active',
      busy: true
    }
  }
  if (convertState.value === 'completed') {
    return {
      stateKey: 'convert-completed',
      label: '已完成',
      detail: '',
      percent: null,
      tone: 'success',
      icon: CircleCheckIcon,
      busy: false
    }
  }
  // 转换失败 / 中断统一归为失败终态
  return {
    stateKey: 'convert-failed',
    label: '转换失败',
    detail: '',
    percent: null,
    tone: 'danger',
    icon: AlertTriangleIcon,
    busy: false
  }
})

const completedTimeText = computed(() => {
  if (isDownload.value) {
    if (downloadCategory.value === 'completed' || downloadCategory.value === 'failed') {
      return formatTaskTime(row.value?.history?.downloadedAt || row.value?.history?.updatedAt)
    }
    return ''
  }
  if (convertState.value === 'completed' || convertState.value === 'failed') {
    const current = task.value
    return formatTaskTime(current?.completedAt || current?.updatedAt)
  }
  return ''
})

const durationText = computed(() => {
  const ms = isDownload.value ? row.value?.history?.durationMs : task.value?.durationMs
  return ms != null && ms > 0 ? `耗时 ${formatDurationMs(ms)}` : ''
})

const infoText = computed(() => {
  const time = completedTimeText.value
  if (isDownload.value) {
    const label = time ? `下载于 ${time}` : '下载'
    return [label, time ? durationText.value : ''].filter(Boolean).join(' · ')
  }
  const label = time ? `转换于 ${time}` : '转换'
  return [label, time ? durationText.value : ''].filter(Boolean).join(' · ')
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
const statusActionLabel = computed(() => {
  if (canResume.value) return '继续下载'
  if (canPause.value) return '暂停下载'
  return ''
})

const failureReason = computed(() => {
  if (isDownload.value) {
    const historyError = row.value?.history?.errorMessage?.trim()
    const liveMessage = downloadItem.value.message?.trim()
    const reason = historyError || liveMessage
    if (reason) return reason
    const status = row.value?.history?.status
    if (status === 'interrupted') return '应用上次运行时中断'
    if (status === 'cancelled') return '任务已取消'
    return '未记录具体原因'
  }
  const message = task.value?.message?.trim()
  if (message) return message
  if (task.value?.status === 'interrupted') return '应用上次运行时中断'
  return '未记录具体原因'
})

const statusTooltip = computed(() => {
  if (canResume.value) return '点击继续下载'
  if (canPause.value) return '点击暂停下载'
  if (isFailedState.value) return failureReason.value
  if (isDownload.value) return '正在转换中'
  if (task.value?.status === 'waiting') return '等待转换中'
  return '正在转换中'
})

const onStatusAction = (): void => {
  if (canResume.value) {
    handleResume()
    return
  }
  if (canPause.value) handlePause()
}
const canCancel = computed(
  () => isDownload.value && ['waiting', 'downloading', 'paused'].includes(downloadItem.value.status)
)
const canCancelMerging = computed(() => isDownload.value && isMerging.value)
const isPlayable = computed(() => hasOutputFile.value)
const canDeleteTask = computed(() => {
  if (!isDownload.value && !canDeleteConvert.value) return false
  return isFailedState.value || isCompletedState.value
})

const deleteDescription = computed(() => {
  if (!hasOutputFile.value) return '将移除该任务记录。'
  return isDownload.value
    ? '默认只移除该分P记录。勾选后才会删除下载的视频文件。'
    : '默认只移除该任务记录。勾选后才会删除生成的视频文件。'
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
  const rows =
    props.item.kind === 'download'
      ? downloadDetailRows(props.item.row, downloadItem.value)
      : convertDetailRows(props.item.task)
  return rows.map(row =>
    row.label === 'UP 主' ? { ...row, value: displayUpName.value || '—', avatar: upFace.value || row.avatar } : row
  )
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

const play = async (): Promise<void> => {
  await openLocalPath(outputTarget.value)
}

const onCardDoubleClick = (event: MouseEvent): void => {
  const target = event.target as HTMLElement | null
  if (target?.closest('button')) return
  if (!isPlayable.value) return
  void play()
}
</script>
