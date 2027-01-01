<template>
  <div
    v-if="!ready"
    class="flex h-full min-h-0 flex-col items-center justify-center px-8 text-center">
    <div
      class="flex size-12 items-center justify-center rounded-2xl bg-white/[0.04] text-faint ring-1 ring-white/[0.06]">
      <MousePointerClickIcon class="size-5" />
    </div>
    <p class="mt-4 text-sm text-subtle">在左侧选择视频或番剧</p>
  </div>
  <div
    v-else
    class="flex h-full min-h-0 flex-col">
    <div class="preview-scroll">
      <div
        class="relative w-full overflow-hidden rounded-xl bg-muted"
        :class="isSeason ? 'aspect-3/4' : 'aspect-video'">
        <BiliImage
          :src="cover"
          preset="preview"
          :placeholder-preset="isSeason ? 'poster' : 'card'"
          eager>
          <template #fallback>
            <TvIcon class="size-8 text-faint" />
          </template>
        </BiliImage>
      </div>
      <h2 class="mt-3 h-12 line-clamp-2 break-words text-[15px] text-foreground font-semibold leading-6">
        {{ title }}
      </h2>
      <div
        v-if="isSeason"
        class="mt-2 h-5 flex items-center overflow-hidden whitespace-nowrap text-xs text-faint">
        <span class="truncate">{{ seasonSubtitle }}</span>
      </div>
      <div
        v-else
        class="mt-2 h-5 flex items-center gap-2 overflow-hidden whitespace-nowrap text-xs text-faint">
        <span
          v-if="upName"
          class="min-w-0 inline-flex items-center gap-1.5">
          <UserAvatar
            :src="upFace"
            size="xs" />
          <span class="truncate text-subtle">{{ upName }}</span>
        </span>
        <span
          v-if="dateText"
          class="shrink-0">
          {{ dateText }}
        </span>
      </div>

      <div class="mt-4 border-t border-border pt-3">
        <div class="text-[13px] font-semibold text-subtle">数据</div>
        <div class="mt-2 h-[116px] overflow-x-hidden overflow-y-auto pr-1">
          <div class="grid grid-cols-3 gap-2">
            <div
              v-for="item in statItems"
              :key="item.label"
              class="flex min-w-0 flex-col gap-1 rounded-lg bg-white/[0.035] px-2.5 py-1.5">
              <div class="flex min-w-0 items-center gap-1.5">
                <component
                  :is="item.icon"
                  class="size-3.5 shrink-0 text-faint" />
                <span class="truncate text-[11px] leading-4 text-faint">{{ item.label }}</span>
              </div>
              <div
                class="truncate pt-1 text-[13px] font-medium leading-4 text-subtle tabular-nums shadow-[0_-0.5px_0_0_rgba(255,255,255,0.06)]"
                :title="item.value">
                {{ item.value }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="mt-4 border-t border-border pt-3">
        <div class="text-[13px] font-semibold text-subtle">作品信息</div>
        <div class="mt-2 h-[116px] overflow-x-hidden overflow-y-auto pr-1">
          <div class="grid grid-cols-2 gap-2">
            <div
              v-for="item in infoItems"
              :key="item.label"
              class="flex min-w-0 flex-col gap-1 rounded-lg bg-white/[0.035] px-2.5 py-1.5">
              <div class="flex min-w-0 items-center gap-1.5">
                <component
                  :is="item.icon"
                  class="size-3.5 shrink-0 text-faint" />
                <span class="truncate text-[11px] leading-4 text-faint">{{ item.label }}</span>
              </div>
              <div
                class="truncate pt-1 text-[13px] font-medium leading-4 text-subtle shadow-[0_-0.5px_0_0_rgba(255,255,255,0.06)]"
                :title="item.value">
                {{ item.value }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="mt-4 border-t border-border pt-3">
        <div class="text-[13px] font-semibold text-subtle">简介</div>
        <div
          v-if="introLoading"
          class="mt-2 h-24 flex flex-col gap-2">
          <Skeleton class="h-4 w-full" />
          <Skeleton class="h-4 w-11/12" />
          <Skeleton class="h-4 w-2/3" />
        </div>
        <div
          v-else
          class="mt-2 h-24 overflow-x-hidden overflow-y-auto pr-1">
          <p
            v-if="intro"
            class="min-w-0 whitespace-pre-wrap wrap-anywhere text-[13px] text-subtle leading-6">
            {{ introText }}
          </p>
          <p
            v-else
            class="text-[13px] text-faint">
            暂无简介
          </p>
        </div>
      </div>

      <div
        v-if="showEpisodes"
        class="mt-4 border-t border-border pt-3">
        <div class="text-[13px] font-semibold text-subtle">分集</div>
        <div
          v-if="episodesLoading"
          class="mt-2 flex flex-col gap-1.5">
          <div class="h-8 flex items-center">
            <Skeleton class="h-4 w-36" />
          </div>
          <Skeleton
            v-for="n in episodeSkeletonCount"
            :key="n"
            class="h-9 w-full rounded-lg" />
        </div>
        <div
          v-else
          class="flex flex-col gap-2">
          <div class="h-8 flex items-center justify-between gap-2">
            <div class="min-w-0 flex items-center gap-1.5 text-xs text-faint">
              <component
                :is="episodeStatusIcon"
                class="size-3.5 shrink-0"
                :class="fullyDownloaded ? 'text-[#4cc38a]' : hasActiveDownload ? 'text-primary' : 'text-faint'" />
              <span class="truncate">{{ episodeSummary }}</span>
            </div>
            <button
              v-if="showSelectAll"
              type="button"
              class="shrink-0 cursor-pointer text-xs text-subtle transition-colors duration-150 hover:text-primary"
              @click="toggleAll">
              {{ allSelectableChecked ? '取消全选' : '全选未下载' }}
            </button>
          </div>
          <div
            v-for="row in episodeRows"
            :key="row.key"
            class="flex h-9 w-full items-center gap-2 rounded-lg border pl-3 pr-[3px] text-[13px] transition-colors duration-150"
            :class="episodeRowClass(row)"
            @click="onEpisodeRowClick(row)">
            <span
              class="min-w-0 flex-1 truncate"
              :class="row.checked ? 'text-primary' : 'text-subtle'">
              {{ row.label }}
            </span>
            <span
              v-show="row.active"
              class="flex size-7 shrink-0 items-center justify-center rounded-sm"
              aria-label="下载中">
              <Loader class="size-3.5 animate-spin text-faint" />
            </span>
            <button
              v-show="row.downloaded"
              type="button"
              class="group flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm transition-colors duration-150 hover:bg-white/8"
              aria-label="播放"
              @click.stop="playEpisode(row.key)">
              <CirclePlayIcon class="size-3.5 text-faint transition-colors duration-150 group-hover:text-foreground" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="invalid || showFooterDownload"
      class="h-14 shrink-0 flex items-center px-4 border-t border-border">
      <div
        v-if="invalid"
        class="text-xs text-faint">
        该视频已失效，无法下载
      </div>
      <div
        v-else
        class="flex w-full items-center gap-2">
        <Skeleton
          v-if="showFooterDownload && showQualitiesSkeleton"
          class="h-8 w-28 shrink-0 rounded-lg" />
        <Select
          v-else-if="showFooterDownload"
          :model-value="qnValue"
          :disabled="qualityDisabled"
          @update:model-value="onQnChange">
          <SelectTrigger
            class="h-8 w-28 shrink-0 text-xs [&_svg]:rotate-180"
            aria-label="清晰度">
            <SelectValue placeholder="清晰度" />
          </SelectTrigger>
          <SelectContent
            side="top"
            position="popper"
            align="start"
            :side-offset="6">
            <SelectGroup>
              <SelectItem
                v-for="option in qnOptions"
                :key="option.qn"
                :value="String(option.qn)">
                {{ option.label }}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <div class="ml-auto flex items-center gap-2">
          <Skeleton
            v-if="showFooterDownload && pagesLoading"
            class="h-7 w-24 shrink-0 rounded-full" />
          <ProgressCapsule
            v-else-if="showFooterDownload"
            size="sm"
            :label="downloadLabel"
            :disabled="downloadDisabled"
            :icon="DownloadIcon"
            :aria-label="downloadLabel"
            @click="downloadSelected" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  CircleCheck as CircleCheckIcon,
  CirclePlay as CirclePlayIcon,
  Clapperboard as ClapperboardIcon,
  Clock as ClockIcon,
  Coins as CoinsIcon,
  Download as DownloadIcon,
  FileText as FileTextIcon,
  MapPin as MapPinIcon,
  MessageSquare as MessageSquareIcon,
  Monitor as MonitorIcon,
  MousePointerClick as MousePointerClickIcon,
  Play as PlayIcon,
  Share2 as Share2Icon,
  Star as StarIcon,
  Tag as TagIcon,
  ThumbsUp as ThumbsUpIcon,
  Loader,
  Tv as TvIcon
} from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import UserAvatar from '@renderer/components/UserAvatar.vue'
import ProgressCapsule from '@renderer/components/ProgressCapsule.vue'
import { useDelayedFlag } from '@renderer/composables/useDelayedFlag'
import { SKELETON_DELAY_MS } from '@renderer/constants/ui'
import { openLocalPath } from '@renderer/utils/open-file'
import { toastError } from '@renderer/utils/toast'
import { fetchVideoDetail, type BangumiSeasonMeta } from '@renderer/services/library'
import { useDownloadStore } from '@renderer/store/download'
import { usePreferenceStore } from '@renderer/store/preference'
import { formatCount, formatDate, formatDuration } from '@renderer/utils/media'
import {
  clampDownloadQn,
  DOWNLOAD_QN_OPTIONS,
  DOWNLOAD_QN_VALUES,
  pickPreferredDownloadQn,
  type DownloadQn
} from '@shared/download'
import type { BangumiFollowItem, BiliVideoPage, CollectionMedia, VideoViewDetail } from '@shared/types'
import { toErrorMessage } from '@shared/error'
import type { Component } from 'vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

type EpisodeRow = {
  key: string
  label: string
  checked: boolean
  disabled: boolean
  active: boolean
  downloaded: boolean
}

type InfoItem = {
  label: string
  value: string
  icon: Component
}

const props = withDefaults(
  defineProps<{
    payload?: CollectionMedia | null
    season?: BangumiFollowItem | null
    items?: CollectionMedia[]
    loading?: boolean
    itemsLoading?: boolean
    evaluate?: string
    seasonMeta?: BangumiSeasonMeta | null
  }>(),
  {
    payload: null,
    season: null,
    items: () => [],
    loading: false,
    itemsLoading: false,
    evaluate: '',
    seasonMeta: null
  }
)

const downloadStore = useDownloadStore()
const preferenceStore = usePreferenceStore()
const introSkeleton = useDelayedFlag(SKELETON_DELAY_MS)
const showIntroSkeleton = introSkeleton.visible
const pagesSkeleton = useDelayedFlag(SKELETON_DELAY_MS)
const showPagesSkeleton = pagesSkeleton.visible
const introOverride = ref('')
const ownerOverride = ref('')
const avatarOverride = ref('')
const dateOverride = ref(0)
const detailStats = ref<VideoViewDetail['stats'] | null>(null)
const detailTname = ref('')
const detailResolution = ref<{ width: number; height: number } | null>(null)
const detailCopyright = ref<number | null>(null)
const detailDuration = ref(0)
const selectedCids = ref<number[]>([])
const selectedKeys = ref<string[]>([])
const selectedQn = ref<DownloadQn>(clampDownloadQn(preferenceStore.preference['download-config'].qn))
const availableQns = ref<DownloadQn[]>([])
const qualitiesLoading = ref(false)
const qualitiesSkeleton = useDelayedFlag(SKELETON_DELAY_MS)
const showQualitiesSkeleton = qualitiesSkeleton.visible
let loadSeq = 0

type QualityCacheEntry = { qns: DownloadQn[]; selectedQn: DownloadQn }
const qualityCache = new Map<string, QualityCacheEntry>()
const ugcSelectionCache = new Map<string, number[]>()
const seasonSelectionCache = new Map<number, string[]>()

const currentSourceKey = computed(() => {
  if (props.season) return `season:${props.season.seasonId}`
  const bvid = props.payload?.video.bvid
  return bvid ? `ugc:${bvid}` : ''
})

const rememberSelection = (): void => {
  if (props.season) {
    seasonSelectionCache.set(props.season.seasonId, [...selectedKeys.value])
    return
  }
  const bvid = props.payload?.video.bvid
  if (bvid) ugcSelectionCache.set(bvid, [...selectedCids.value])
}

const isSeason = computed(() => Boolean(props.season))
const ready = computed(() => Boolean(props.payload || props.season))
const video = computed(() => props.payload?.video ?? null)
const cover = computed(() => (isSeason.value ? props.season?.cover : video.value?.cover) || '')
const title = computed(() => (isSeason.value ? props.season?.title : video.value?.title) || '')
const upName = computed(() => ownerOverride.value || video.value?.upper.name || '')
const upFace = computed(() => avatarOverride.value || video.value?.upper.face || '')
const intro = computed(() => {
  if (isSeason.value) return props.evaluate || props.items[0]?.video.intro || ''
  return introOverride.value || video.value?.intro || ''
})
const introText = computed(() => intro.value.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n'))
const dateText = computed(() => formatDate(dateOverride.value || video.value?.pubtime || video.value?.ctime))
const seasonSubtitle = computed(() => {
  if (!props.season) return ''
  return [props.season.newEpIndexShow, props.season.progress].filter(Boolean).join(' · ')
})

const statText = (value?: number): string => formatCount(value) || '—'

const SEASON_TYPE_LABELS: Record<number, string> = {
  1: '番剧',
  2: '电影',
  3: '纪录片',
  4: '国创',
  5: '电视剧',
  6: '漫画',
  7: '综艺'
}

const ugcStats = computed(() => {
  const stats = detailStats.value
  const counts = video.value?.cnt_info
  return {
    view: stats?.view ?? counts?.play,
    danmaku: stats?.danmaku ?? counts?.danmaku,
    like: stats?.like,
    favorite: stats?.favorite ?? counts?.collect,
    coin: stats?.coin,
    share: stats?.share
  }
})

const statItems = computed<InfoItem[]>(() => {
  const stats = isSeason.value ? props.seasonMeta?.stats : ugcStats.value
  return [
    { label: '播放', value: statText(stats?.view), icon: PlayIcon },
    { label: '弹幕', value: statText(stats?.danmaku), icon: MessageSquareIcon },
    { label: '点赞', value: statText(stats?.like), icon: ThumbsUpIcon },
    { label: '收藏', value: statText(stats?.favorite), icon: StarIcon },
    { label: '投币', value: statText(stats?.coin), icon: CoinsIcon },
    { label: '分享', value: statText(stats?.share), icon: Share2Icon }
  ]
})

const infoItems = computed<InfoItem[]>(() => {
  if (isSeason.value) {
    const meta = props.seasonMeta
    const score = meta?.rating?.score
    const rating = typeof score === 'number' && score > 0 ? score.toFixed(1) : '—'
    const typeName = meta?.typeName || SEASON_TYPE_LABELS[Number(props.season?.seasonType)] || '—'
    const areas = meta?.areas?.length ? meta.areas.join(' / ') : '—'
    const finish = meta?.isFinish ?? (props.season ? props.season.isFinish === 1 : undefined)
    const status =
      finish == null ? '—' : finish ? `已完结${meta?.total && meta.total > 0 ? ` · 共${meta.total}话` : ''}` : '连载中'
    return [
      { label: '评分', value: rating, icon: StarIcon },
      { label: '类型', value: typeName, icon: ClapperboardIcon },
      { label: '地区', value: areas, icon: MapPinIcon },
      { label: '状态', value: status, icon: CircleCheckIcon }
    ]
  }

  const resolution = detailResolution.value
  const resolutionText = resolution ? `${resolution.width}×${resolution.height}` : '—'
  const duration = detailDuration.value || video.value?.duration || 0
  const durationText = duration > 0 ? formatDuration(duration) : '—'
  const copyright = detailCopyright.value === 1 ? '原创' : detailCopyright.value === 2 ? '转载' : '—'
  return [
    { label: '分区', value: detailTname.value || '—', icon: TagIcon },
    { label: '分辨率', value: resolutionText, icon: MonitorIcon },
    { label: '时长', value: durationText, icon: ClockIcon },
    { label: '来源', value: copyright, icon: FileTextIcon }
  ]
})
const pages = computed<BiliVideoPage[]>(() => {
  if (!video.value) return []
  return downloadStore.pagesByBvid[video.value.bvid] ?? []
})
const pagesLoading = computed(() => {
  if (!video.value) return false
  return Boolean(downloadStore.pagesLoading[video.value.bvid])
})
const invalid = computed(() => Boolean(video.value && video.value.attr !== 0))
const isMultiPart = computed(() => {
  if (isSeason.value) return props.items.length > 1
  if (pages.value.length > 1) return true
  return (Number(video.value?.page) || 0) > 1
})
const showEpisodes = computed(() => isSeason.value || Boolean(video.value))
const introLoading = computed(() => (isSeason.value ? props.loading : showIntroSkeleton.value && !intro.value))
const episodesLoading = computed(() =>
  isSeason.value ? props.loading : showPagesSkeleton.value && !pages.value.length
)
const episodeSkeletonCount = computed(() => {
  if (isSeason.value) return 6
  const count = Number(video.value?.page) || 1
  return Math.min(8, Math.max(1, count))
})
const qnValue = computed(() => (availableQns.value.includes(selectedQn.value) ? String(selectedQn.value) : undefined))
const qnOptions = computed(() => {
  if (!availableQns.value.length) return []
  const allowed = new Set(availableQns.value)
  return DOWNLOAD_QN_OPTIONS.filter(option => allowed.has(option.qn))
})
const preferredQn = computed(() => clampDownloadQn(preferenceStore.preference['download-config'].qn))
const downloadLabel = computed(() => (isMultiPart.value ? '下载所选' : '下载'))

const isOgvActive = (item: CollectionMedia): boolean => {
  if (!item.cid) return false
  return downloadStore.isCidActive(item.video.bvid, item.cid)
}

const isPartDownloaded = (bvid: string, cid: number): boolean => {
  return downloadStore.isCidDownloaded(bvid, cid)
}

const playPathOf = (item: CollectionMedia): string => {
  if (!item.cid) return ''
  return downloadStore.getItem(item.video.bvid, item.cid).outputPath
}

const episodeRows = computed<EpisodeRow[]>(() => {
  if (isSeason.value) {
    return props.items.map(item => {
      const active = isOgvActive(item)
      const downloaded = Boolean(item.cid && isPartDownloaded(item.video.bvid, item.cid))
      return {
        key: item.key,
        label: item.video.title,
        checked: !active && !downloaded && selectedKeys.value.includes(item.key),
        disabled: active || downloaded,
        active,
        downloaded
      }
    })
  }
  if (!video.value) return []
  return pages.value.map(page => {
    const active = downloadStore.isCidActive(video.value!.bvid, page.cid)
    const downloaded = isPartDownloaded(video.value!.bvid, page.cid)
    return {
      key: String(page.cid),
      label: `P${page.page} ${page.part}`,
      checked: !active && !downloaded && selectedCids.value.includes(page.cid),
      disabled: active || downloaded,
      active,
      downloaded
    }
  })
})

const episodeUnit = computed(() => (isSeason.value ? '话' : 'P'))

const episodeTotal = computed(() => {
  if (isSeason.value) return props.items.length
  return pages.value.length
})

const downloadedCount = computed(() => episodeRows.value.filter(row => row.downloaded).length)

const episodeSummary = computed(
  () => `已下载 ${downloadedCount.value}${episodeUnit.value} / 共 ${episodeTotal.value}${episodeUnit.value}`
)

const episodeStatusIcon = computed(() => {
  if (fullyDownloaded.value) return CircleCheckIcon
  return DownloadIcon
})

const hasActiveDownload = computed(() => {
  if (isSeason.value) return props.items.some(item => isOgvActive(item))
  if (!video.value) return false
  return pages.value.some(page => downloadStore.isCidActive(video.value!.bvid, page.cid))
})

const showSelectAll = computed(() => {
  if (fullyDownloaded.value) return false
  if (episodeTotal.value <= 1) return false
  if (isSeason.value) return selectableSeasonItems.value.length > 0
  return selectableCids.value.length > 0
})

const selectableCids = computed(() => {
  if (!video.value) return []
  return pages.value
    .filter(
      page => !downloadStore.isCidActive(video.value!.bvid, page.cid) && !isPartDownloaded(video.value!.bvid, page.cid)
    )
    .map(page => page.cid)
})

const selectableSeasonItems = computed(() =>
  props.items.filter(item => !isOgvActive(item) && !(item.cid && isPartDownloaded(item.video.bvid, item.cid)))
)

const allSelectableChecked = computed(() => {
  if (isSeason.value) {
    return (
      selectableSeasonItems.value.length > 0 &&
      selectableSeasonItems.value.every(item => selectedKeys.value.includes(item.key))
    )
  }
  return selectableCids.value.length > 0 && selectableCids.value.every(cid => selectedCids.value.includes(cid))
})

const canEnqueue = computed(() => {
  if (isSeason.value) {
    return selectedKeys.value.some(key => selectableSeasonItems.value.some(item => item.key === key))
  }
  if (!video.value) return false
  return selectedCids.value.some(cid => selectableCids.value.includes(cid))
})

const downloadDisabled = computed(() => {
  if (qualitiesLoading.value) return true
  if (pagesLoading.value) return true
  return !canEnqueue.value
})

const qualityDisabled = computed(() => {
  if (qualitiesLoading.value) return true
  if (fullyDownloaded.value) return true
  return !canEnqueue.value
})

const showFooterDownload = computed(() => !fullyDownloaded.value)

const fullyDownloaded = computed(() => {
  if (isSeason.value) {
    const list = props.items.filter(item => item.cid)
    return list.length > 0 && list.every(item => isPartDownloaded(item.video.bvid, item.cid!))
  }
  if (!video.value || !pages.value.length) return false
  return pages.value.every(page => isPartDownloaded(video.value!.bvid, page.cid))
})

const applyQualities = (qns: DownloadQn[], cacheKey = currentSourceKey.value): void => {
  const nextQns = qns.length ? [...qns] : [...DOWNLOAD_QN_VALUES]
  const cachedQn = cacheKey ? qualityCache.get(cacheKey)?.selectedQn : undefined
  const selected =
    cachedQn !== undefined && nextQns.includes(cachedQn)
      ? cachedQn
      : pickPreferredDownloadQn(nextQns, preferredQn.value)
  availableQns.value = nextQns
  selectedQn.value = selected
  if (cacheKey) qualityCache.set(cacheKey, { qns: [...nextQns], selectedQn: selected })
}

function startDetailLoading(): void {
  introSkeleton.start()
}

function stopDetailLoading(): void {
  introSkeleton.stop()
}

function startPagesLoading(): void {
  pagesSkeleton.start()
}

function stopPagesLoading(): void {
  pagesSkeleton.stop()
}

function startQualitiesLoading(): void {
  qualitiesLoading.value = true
  qualitiesSkeleton.start()
}

function stopQualitiesLoading(): void {
  qualitiesLoading.value = false
  qualitiesSkeleton.stop()
}

const loadQualitiesFor = async (
  seq: number,
  query: { bvid: string; cid: number; kind?: 'ugc' | 'ogv'; epId?: number },
  cacheKey = currentSourceKey.value
): Promise<void> => {
  if (seq !== loadSeq) return
  const cached = cacheKey ? qualityCache.get(cacheKey) : undefined
  if (cached) {
    availableQns.value = [...cached.qns]
    selectedQn.value = cached.selectedQn
    stopQualitiesLoading()
    return
  }
  startQualitiesLoading()
  try {
    const qns = await downloadStore.loadQualities(query)
    if (seq !== loadSeq) return
    applyQualities(qns, cacheKey)
  } catch {
    if (seq !== loadSeq) return
    applyQualities([], cacheKey)
  } finally {
    if (seq === loadSeq) stopQualitiesLoading()
  }
}

const onQnChange = (value: unknown): void => {
  const qn = clampDownloadQn(value)
  if (availableQns.value.length && !availableQns.value.includes(qn)) return
  selectedQn.value = qn
  const key = currentSourceKey.value
  if (key) {
    qualityCache.set(key, {
      qns: [...(availableQns.value.length ? availableQns.value : DOWNLOAD_QN_VALUES)],
      selectedQn: qn
    })
  }
}

const episodeRowClass = (row: EpisodeRow): string => {
  if (row.disabled) return 'border-transparent bg-white/3'
  if (row.checked) return 'cursor-pointer border-transparent bg-white/6'
  return 'cursor-pointer border-transparent bg-white/4 hover:bg-white/6'
}

const onEpisodeRowClick = (row: EpisodeRow): void => {
  if (row.disabled) return
  toggleEpisode(row.key)
}

const toggleEpisode = (key: string): void => {
  const row = episodeRows.value.find(item => item.key === key)
  if (row?.disabled) return
  if (isSeason.value) {
    selectedKeys.value = selectedKeys.value.includes(key)
      ? selectedKeys.value.filter(item => item !== key)
      : [...selectedKeys.value, key]
    rememberSelection()
    return
  }
  const cid = Number(key)
  if (!Number.isFinite(cid)) return
  selectedCids.value = selectedCids.value.includes(cid)
    ? selectedCids.value.filter(item => item !== cid)
    : [...selectedCids.value, cid]
  rememberSelection()
}

const toggleAll = (): void => {
  if (isSeason.value) {
    selectedKeys.value = allSelectableChecked.value ? [] : selectableSeasonItems.value.map(item => item.key)
  } else {
    selectedCids.value = allSelectableChecked.value ? [] : [...selectableCids.value]
  }
  rememberSelection()
}

const downloadSelected = (): void => {
  const qn = pickPreferredDownloadQn(availableQns.value, selectedQn.value)
  if (isSeason.value) {
    const targets = props.items.filter(
      item =>
        selectedKeys.value.includes(item.key) &&
        item.cid &&
        !isOgvActive(item) &&
        !isPartDownloaded(item.video.bvid, item.cid)
    )
    for (const item of targets) {
      downloadStore.enqueuePart(
        item.video,
        item.folderName,
        {
          cid: item.cid!,
          page: item.index ?? 1,
          part: item.partTitle || '',
          duration: item.video.duration
        },
        props.items.length || 1,
        { kind: 'ogv', epId: item.epId, qn, ogvCategory: item.ogvCategory ?? 'bangumi' }
      )
    }
    return
  }

  const current = props.payload
  if (!current) return
  const list = pages.value.length ? pages.value : []
  const targets = list.filter(
    page =>
      selectedCids.value.includes(page.cid) &&
      !downloadStore.isCidActive(current.video.bvid, page.cid) &&
      !isPartDownloaded(current.video.bvid, page.cid)
  )
  for (const page of targets) {
    downloadStore.enqueuePart(current.video, current.folderName, page, list.length || 1, { kind: 'ugc', qn })
  }
}

const openLocalFile = async (path: string): Promise<void> => {
  await openLocalPath(path)
}

const playEpisode = async (key: string): Promise<void> => {
  if (isSeason.value) {
    const item = props.items.find(entry => entry.key === key)
    await openLocalFile(item ? playPathOf(item) : '')
    return
  }
  if (!video.value) return
  const cid = Number(key)
  if (!Number.isFinite(cid)) return
  await openLocalFile(downloadStore.getItem(video.value.bvid, cid).outputPath)
}

watch(
  () => currentSourceKey.value,
  key => {
    stopQualitiesLoading()
    const cached = key ? qualityCache.get(key) : undefined
    if (cached) {
      availableQns.value = [...cached.qns]
      selectedQn.value = cached.selectedQn
    } else {
      availableQns.value = []
    }
  }
)

const applyDetail = (detail: VideoViewDetail): void => {
  introOverride.value = detail.desc
  ownerOverride.value = detail.owner.name
  avatarOverride.value = detail.owner.face || ''
  dateOverride.value = detail.pubdate
  detailStats.value = detail.stats ?? null
  detailTname.value = detail.tname ?? ''
  detailResolution.value = detail.resolution ?? null
  detailCopyright.value = detail.copyright ?? null
  detailDuration.value = detail.duration || 0
}

const loadUgcDetail = async (seq: number, bvid: string): Promise<void> => {
  startDetailLoading()
  try {
    const detail = await fetchVideoDetail(bvid)
    if (seq !== loadSeq) return
    applyDetail(detail)
  } catch {
    // 收藏列表里的 intro / upper / pubtime 仍可兜底显示
  } finally {
    if (seq === loadSeq) stopDetailLoading()
  }
}

const loadUgcPages = async (seq: number, bvid: string): Promise<void> => {
  const hasCachedPages = Boolean(downloadStore.pagesByBvid[bvid]?.length)
  if (!hasCachedPages) startPagesLoading()
  try {
    const list = await downloadStore.loadPages(bvid)
    if (seq !== loadSeq) return
    const cid = list[0]?.cid
    const cacheKey = `ugc:${bvid}`
    if (cid) {
      void loadQualitiesFor(seq, { bvid, cid, kind: 'ugc' }, cacheKey)
    } else {
      applyQualities([], cacheKey)
      stopQualitiesLoading()
    }
  } catch (error) {
    if (seq !== loadSeq) return
    applyQualities([], `ugc:${bvid}`)
    stopQualitiesLoading()
    toastError(toErrorMessage(error))
  } finally {
    if (seq === loadSeq) stopPagesLoading()
  }
}

watch(
  () => props.payload,
  payload => {
    const seq = ++loadSeq
    introOverride.value = ''
    ownerOverride.value = ''
    avatarOverride.value = ''
    dateOverride.value = 0
    detailStats.value = null
    detailTname.value = ''
    detailResolution.value = null
    detailCopyright.value = null
    detailDuration.value = 0
    const bvid = payload?.video.bvid
    const cachedCids = bvid ? ugcSelectionCache.get(bvid) : undefined
    selectedCids.value = cachedCids ? [...cachedCids] : []
    stopDetailLoading()
    stopPagesLoading()
    if (!payload || payload.kind !== 'ugc' || !bvid) return

    void loadUgcDetail(seq, bvid)
    void loadUgcPages(seq, bvid)
  }
)

watch(
  () => {
    const first = props.items.find(item => Number(item.cid) > 0)
    if (!props.season || !first?.cid) return ''
    return `${first.video.bvid}:${first.cid}:${first.epId ?? ''}`
  },
  key => {
    if (!key || !props.season) return
    const first = props.items.find(item => Number(item.cid) > 0)
    if (!first?.cid) return
    const seq = ++loadSeq
    const cacheKey = `season:${props.season.seasonId}`
    void loadQualitiesFor(
      seq,
      {
        bvid: first.video.bvid,
        cid: first.cid,
        kind: 'ogv',
        epId: first.epId
      },
      cacheKey
    )
  }
)

watch(
  () => props.season?.seasonId,
  seasonId => {
    if (!seasonId) {
      selectedKeys.value = []
      return
    }
    const cached = seasonSelectionCache.get(seasonId)
    selectedKeys.value = cached ? [...cached] : []
  }
)

const autoSelectEpisodes = computed(() => preferenceStore.preference['auto-select-episodes'] === true)

// 自动全选：UGC 视频的所有可下载分集
let autoSelectedPayload: CollectionMedia | null = null
watch(
  () => [props.payload, pages.value, autoSelectEpisodes.value] as const,
  ([payload, list, auto]) => {
    if (!auto || !payload || payload.kind !== 'ugc') {
      autoSelectedPayload = null
      return
    }
    // 已有缓存选择时直接沿用，避免切换视频时闪动
    const bvid = payload.video.bvid
    if (ugcSelectionCache.has(bvid)) return
    // 同一视频只自动全选一次，避免手动取消后又被重新勾上
    if (autoSelectedPayload === payload) return
    autoSelectedPayload = null
    if (!list.length) return
    selectedCids.value = [...selectableCids.value]
    autoSelectedPayload = payload
    ugcSelectionCache.set(bvid, [...selectedCids.value])
  },
  { immediate: true }
)

// 自动全选：番剧 / 剧集的所有可下载分集
let autoSelectedSeason: { seasonId: number; items: CollectionMedia[] } | null = null
watch(
  () => [props.season, props.items, props.itemsLoading, autoSelectEpisodes.value] as const,
  ([season, items, itemsLoading, auto]) => {
    if (!auto || !season) {
      autoSelectedSeason = null
      return
    }
    // 已有缓存选择时直接沿用，避免切换番剧时闪动
    if (seasonSelectionCache.has(season.seasonId)) return
    // 同一季同一批分集只自动全选一次，手动取消后不再重选
    if (autoSelectedSeason?.seasonId === season.seasonId && autoSelectedSeason.items === items) return
    autoSelectedSeason = null
    if (itemsLoading || !items.length) return
    selectedKeys.value = selectableSeasonItems.value.map(item => item.key)
    autoSelectedSeason = { seasonId: season.seasonId, items }
    seasonSelectionCache.set(season.seasonId, [...selectedKeys.value])
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  introSkeleton.dispose()
  pagesSkeleton.dispose()
  qualitiesSkeleton.dispose()
})
</script>
