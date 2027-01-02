<template>
  <div class="flex h-full min-h-0 flex-col overflow-hidden bg-panel">
    <div
      v-if="!item"
      class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-faint">
      <PlayIcon class="size-7 text-faint/50" />
      <span class="text-xs">选择左侧成片查看详情</span>
    </div>

    <template v-else>
      <!-- Hero 预览头图 -->
      <div class="relative aspect-video w-full shrink-0 overflow-hidden border-b border-border bg-muted">
        <BiliImage
          :src="item.cover"
          :local-path="item.localCoverPath"
          preset="card"
          eager>
          <template #fallback>
            <TvIcon class="size-10 text-faint" />
          </template>
        </BiliImage>
        <div class="pointer-events-none absolute inset-0 cover-bottom-scrim" />
        <button
          type="button"
          class="group absolute inset-0 flex cursor-pointer items-center justify-center"
          aria-label="播放当前成片"
          @click="playPrimary">
          <span
            class="inline-flex size-12 items-center justify-center rounded-full bg-white/18 text-white ring-1 ring-white/35 backdrop-blur-md transition-all group-hover:scale-105 group-hover:bg-white/28">
            <PlayIcon class="size-5 translate-x-[1px] fill-current" />
          </span>
        </button>
        <div class="pointer-events-none absolute inset-x-0 top-2.5 flex items-center justify-between px-3">
          <span class="rounded-md bg-black/58 px-2 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-md">
            {{ source === 'download' ? '下载视频' : '本地缓存' }}
          </span>
          <span
            v-if="heroSpecText"
            class="rounded-md bg-black/58 px-2 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-md tabular-nums">
            {{ heroSpecText }}
          </span>
        </div>
      </div>

      <!-- 标题与主操作 -->
      <div class="shrink-0 space-y-3 border-b border-border px-4 pb-3 pt-3.5">
        <div class="space-y-1">
          <h3 class="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">{{ item.title }}</h3>
          <p class="truncate text-xs text-subtle">{{ item.subtitle }} · 共 {{ totalSizeText }}</p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 active:opacity-80"
            @click="playPrimary">
            <PlayIcon class="size-3.5 fill-current" />
            <span>{{ primaryCtaLabel }}</span>
          </button>
          <button
            type="button"
            class="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            @click="emit('reveal', primaryPath)">
            <FolderOpenIcon class="size-3.5 text-subtle" />
            <span>打开位置</span>
          </button>
          <button
            type="button"
            title="删除记录或文件"
            aria-label="删除"
            class="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-subtle transition-colors hover:border-destructive/45 hover:text-destructive"
            @click="openDelete(item.episodes)">
            <Trash2Icon class="size-3.5" />
          </button>
        </div>
      </div>

      <!-- 合集分集视图 -->
      <template v-if="isCollection">
        <div class="flex shrink-0 items-center justify-between px-4 pb-2 pt-3.5">
          <div class="flex items-center gap-2">
            <h4 class="text-xs font-semibold text-foreground">本地分集</h4>
            <span class="text-xs text-faint tabular-nums">{{ countBadge }}</span>
          </div>
          <div class="inline-flex items-center rounded-lg border border-border bg-sidebar p-0.5">
            <button
              type="button"
              class="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors"
              :class="
                finishedStore.episodeView === 'list' ? 'bg-accent text-foreground' : 'text-subtle hover:text-foreground'
              "
              @click="finishedStore.episodeView = 'list'">
              <ListIcon class="size-3" />
              列表
            </button>
            <button
              type="button"
              class="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors"
              :class="
                finishedStore.episodeView === 'grid' ? 'bg-accent text-foreground' : 'text-subtle hover:text-foreground'
              "
              @click="finishedStore.episodeView = 'grid'">
              <LayoutGridIcon class="size-3" />
              宫格
            </button>
          </div>
        </div>

        <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4">
          <div
            v-if="finishedStore.episodeView === 'list'"
            class="space-y-1">
            <div
              v-for="ep in item.episodes"
              :key="ep.key"
              role="button"
              tabindex="0"
              class="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:bg-card"
              @click="emit('play', ep.outputPath)"
              @keydown.enter.prevent="emit('play', ep.outputPath)">
              <div
                class="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-medium text-subtle tabular-nums">
                {{ String(ep.index).padStart(2, '0') }}
              </div>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-medium text-foreground/90">{{ ep.title }}</div>
                <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-faint tabular-nums">
                  <span>{{ formatFileSize(ep.fileSize) || '—' }}</span>
                  <span v-if="ep.completedAt">·</span>
                  <span v-if="ep.completedAt">{{ formatTaskTime(ep.completedAt) }}</span>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  title="打开文件位置"
                  aria-label="打开文件位置"
                  class="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-subtle hover:bg-muted hover:text-foreground"
                  @click.stop="emit('reveal', ep.outputPath)">
                  <FolderOpenIcon class="size-3.5" />
                </button>
                <button
                  type="button"
                  title="删除该集"
                  aria-label="删除该集"
                  class="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-subtle hover:bg-muted hover:text-destructive"
                  @click.stop="openDelete([ep])">
                  <Trash2Icon class="size-3.5" />
                </button>
              </div>
            </div>
          </div>

          <TooltipProvider
            v-else
            :delay-duration="150">
            <div class="grid grid-cols-4 gap-2">
              <Tooltip
                v-for="ep in item.episodes"
                :key="ep.key">
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    class="flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-border bg-card px-1 py-2.5 text-foreground transition-colors hover:border-white/15 hover:bg-accent"
                    @click="emit('play', ep.outputPath)">
                    <span class="text-sm font-semibold leading-none tabular-nums">
                      {{ String(ep.index).padStart(2, '0') }}
                    </span>
                    <span class="text-[11px] text-faint tabular-nums">
                      {{ formatFileSize(ep.fileSize) || '—' }}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipPortal>
                  <TooltipContent
                    side="top"
                    :side-offset="6"
                    class="pointer-events-none z-50 max-w-56 rounded-md border border-white/12 bg-popover px-2.5 py-1 text-xs text-popover-foreground shadow-xl">
                    {{ ep.title }}
                  </TooltipContent>
                </TooltipPortal>
              </Tooltip>
            </div>
          </TooltipProvider>
        </div>
      </template>

      <!-- 单视频元数据卡片 -->
      <div
        v-else
        class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        <div class="divide-y divide-border rounded-xl border border-border bg-card text-xs">
          <div
            v-if="item.qn"
            class="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span class="text-faint">清晰度</span>
            <span class="font-medium text-foreground tabular-nums">{{ qnShortLabel(item.qn) }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span class="text-faint">文件体积</span>
            <span class="font-medium text-foreground tabular-nums">{{ totalSizeText }}</span>
          </div>
          <div
            v-if="item.completedAt"
            class="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span class="text-faint">完成时间</span>
            <span class="text-subtle tabular-nums">{{ formatTaskTime(item.completedAt) }}</span>
          </div>
          <div class="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span class="text-faint">视频编号</span>
            <span class="font-mono text-subtle">{{ item.bvid }}</span>
          </div>
          <div class="space-y-1 px-3.5 py-2.5">
            <div class="text-faint">本地位置</div>
            <div class="break-all font-mono text-[11px] leading-relaxed text-subtle">{{ primaryPath }}</div>
          </div>
        </div>
        <p class="text-xs leading-relaxed text-faint">
          点击「立即播放」、封面播放按钮或双击卡片，即可直接调用系统默认播放器观看。
        </p>
      </div>
    </template>

    <!-- 删除确认弹窗（默认仅移除记录，不删本地视频文件） -->
    <AlertDialog v-model:open="confirmOpen">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ deleteTitle }}</AlertDialogTitle>
          <AlertDialogDescription>{{ deleteDescription }}</AlertDialogDescription>
        </AlertDialogHeader>
        <Field orientation="horizontal">
          <Checkbox
            :id="checkboxId"
            v-model="deleteFile" />
          <FieldLabel
            :for="checkboxId"
            class="font-normal">
            同时删除本地视频文件
          </FieldLabel>
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            @click="confirmDelete">
            删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import {
  FolderOpen as FolderOpenIcon,
  LayoutGrid as LayoutGridIcon,
  List as ListIcon,
  Play as PlayIcon,
  Trash2 as Trash2Icon,
  Tv as TvIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { Tooltip, TooltipProvider, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useFinishedStore } from '@renderer/store/finished'
import { formatFileSize, formatTaskTime } from '@renderer/utils/media'
import {
  formatFinishedCountBadge,
  qnShortLabel,
  type FinishedEpisode,
  type FinishedItem,
  type FinishedSource
} from '@shared/finished'
import { TooltipContent, TooltipPortal } from 'reka-ui'
import { computed, ref, useId } from 'vue'

const props = defineProps<{
  item: FinishedItem | null
  source: FinishedSource
}>()

const emit = defineEmits<{
  play: [outputPath: string]
  reveal: [outputPath: string]
  delete: [payload: { episodes: FinishedEpisode[]; deleteFile: boolean }]
}>()

const finishedStore = useFinishedStore()
const checkboxId = useId()

const confirmOpen = ref(false)
const deleteFile = ref(false)
const pendingEpisodes = ref<FinishedEpisode[]>([])

const isCollection = computed(() => Boolean(props.item && props.item.kind !== 'single'))
const countBadge = computed(() => (props.item ? formatFinishedCountBadge(props.item) : ''))
const totalSizeText = computed(() => (props.item ? formatFileSize(props.item.totalSize) || '—' : '—'))
const primaryEpisode = computed(() => props.item?.episodes[0] ?? null)
const primaryPath = computed(() => primaryEpisode.value?.outputPath ?? '')
const primaryCtaLabel = computed(() =>
  isCollection.value && primaryEpisode.value ? `播放 ${primaryEpisode.value.badge}` : '立即播放'
)
const heroSpecText = computed(() => {
  if (!props.item) return ''
  const qn = qnShortLabel(props.item.qn)
  if (qn) return qn
  return totalSizeText.value !== '—' ? totalSizeText.value : ''
})

const deleteTitle = computed(() => {
  if (pendingEpisodes.value.length > 1) {
    return `删除合集（共 ${pendingEpisodes.value.length} 个文件）`
  }
  return '删除成片记录'
})

const deleteDescription = computed(() => {
  if (pendingEpisodes.value.length > 1) {
    return '将移除该合集下的全部本地记录，默认保留磁盘上的视频文件。'
  }
  return '将移除该条记录，默认保留磁盘上的视频文件。'
})

const playPrimary = (): void => {
  if (primaryPath.value) emit('play', primaryPath.value)
}

const openDelete = (episodes: FinishedEpisode[]): void => {
  if (episodes.length === 0) return
  pendingEpisodes.value = episodes
  deleteFile.value = false
  confirmOpen.value = true
}

const confirmDelete = (): void => {
  const episodes = pendingEpisodes.value
  const removeFile = deleteFile.value
  confirmOpen.value = false
  pendingEpisodes.value = []
  deleteFile.value = false
  if (episodes.length === 0) return
  emit('delete', { episodes, deleteFile: removeFile })
}
</script>
