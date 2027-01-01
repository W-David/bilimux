<template>
  <div class="flex w-full flex-col gap-6">
    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">缓存占用</h2>
      <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        <ClearHistoryRow
          label="图片缓存"
          :size="imageCacheSize"
          dialog-title="清空图片缓存"
          dialog-description="确定要清空本地磁盘中的封面图片缓存吗？清空后需要重新联网加载。"
          success-message="图片缓存已清空"
          :disabled="clearingAll"
          :clear="clearImageCache"
          @clearing-change="onRowClearingChange('image', $event)" />
        <ClearHistoryRow
          label="接口缓存"
          :size="requestCacheSize"
          dialog-title="清空接口缓存"
          dialog-description="确定要清空本地接口缓存吗？清空后需要重新联网请求接口数据。"
          success-message="接口缓存已清空"
          :disabled="clearingAll"
          :clear="clearRequestCache"
          @clearing-change="onRowClearingChange('request', $event)" />
        <ClearHistoryRow
          label="下载记录缓存"
          :size="downloadCacheSize"
          dialog-title="清空下载记录缓存"
          dialog-description="确定要清空全部下载记录缓存吗？此操作不可恢复。"
          success-message="下载记录缓存已清空"
          :disabled="clearingAll"
          :clear="clearDownloadHistory"
          @clearing-change="onRowClearingChange('download', $event)" />
        <ClearHistoryRow
          label="转换记录缓存"
          :size="convertCacheSize"
          dialog-title="清空转换记录缓存"
          dialog-description="确定要清空全部转换记录缓存吗？此操作不可恢复。"
          success-message="转换记录缓存已清空"
          :disabled="clearingAll"
          :clear="clearConvertHistory"
          @clearing-change="onRowClearingChange('convert', $event)" />
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">清理</h2>
      <div class="overflow-hidden rounded-xl border border-border bg-card">
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <div class="flex min-w-0 items-center gap-1.5 text-sm text-foreground">
            <span class="truncate">全部缓存</span>
            <span
              v-if="totalCacheSize"
              class="shrink-0 text-xs text-faint tabular-nums">
              （{{ totalCacheSize }}）
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            class="h-8 shrink-0 px-3 text-xs text-[#c96a6d] hover:text-destructive"
            :disabled="clearingAll || anyRowClearing"
            @click="showClearAllDialog = true">
            <Spinner
              v-if="clearingAll"
              data-icon="inline-start" />
            <Trash2Icon
              v-else
              data-icon="inline-start" />
            <span>清理全部缓存</span>
          </Button>
        </div>
      </div>
    </section>

    <AlertDialog v-model:open="showClearAllDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>清理全部缓存</AlertDialogTitle>
          <AlertDialogDescription>
            <div class="flex flex-col gap-1">
              <span>将清空图片缓存、接口缓存、下载记录缓存和转换记录缓存。</span>
              <span>下载与转换记录将不再显示，已下载的文件不受影响，此操作不可恢复。</span>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            @click="handleClearAll">
            清理全部
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import { Trash2 as Trash2Icon } from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'
import { clearLoadedImageCache } from '@renderer/utils/image-cache'
import { formatFileSize } from '@renderer/utils/media'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import type { HistoryCacheStats, ImageCacheStats, RequestCacheStats } from '@shared/types'
import logger from 'electron-log/renderer'
import { computed, onActivated, onMounted, ref } from 'vue'
import ClearHistoryRow from './ClearHistoryRow.vue'

type CacheKey = 'image' | 'request' | 'download' | 'convert'

const downloadStore = useDownloadStore()
const convertStore = useConvertStore()

const imageCacheStats = ref<ImageCacheStats | null>(null)
const requestCacheStats = ref<RequestCacheStats | null>(null)
const downloadCacheStats = ref<HistoryCacheStats | null>(null)
const convertCacheStats = ref<HistoryCacheStats | null>(null)
const clearingAll = ref(false)
const showClearAllDialog = ref(false)
const clearingRows = ref<Record<CacheKey, boolean>>({
  image: false,
  request: false,
  download: false,
  convert: false
})

const anyRowClearing = computed(() => Object.values(clearingRows.value).some(Boolean))

const formatCacheSize = (bytes: number): string => formatFileSize(bytes) || '暂无'

const imageCacheSize = computed(() => (imageCacheStats.value ? formatCacheSize(imageCacheStats.value.bytes) : ''))

const requestCacheSize = computed(() => (requestCacheStats.value ? formatCacheSize(requestCacheStats.value.bytes) : ''))

const downloadCacheSize = computed(() =>
  downloadCacheStats.value ? formatCacheSize(downloadCacheStats.value.bytes) : ''
)

const convertCacheSize = computed(() => (convertCacheStats.value ? formatCacheSize(convertCacheStats.value.bytes) : ''))

const totalCacheSize = computed(() => {
  const stats = [imageCacheStats.value, requestCacheStats.value, downloadCacheStats.value, convertCacheStats.value]
  if (stats.some(item => item === null)) return ''
  const bytes = stats.reduce((sum, item) => sum + (item?.bytes ?? 0), 0)
  const size = formatFileSize(bytes)
  return size ? `共 ${size}` : '暂无'
})

const loadImageCacheStats = async (): Promise<void> => {
  try {
    imageCacheStats.value = await emitter.invoke('image-cache:stats')
  } catch (error) {
    logger.warn('读取图片缓存统计失败:', error)
  }
}

const loadRequestCacheStats = async (): Promise<void> => {
  try {
    requestCacheStats.value = await emitter.invoke('request-cache:stats')
  } catch (error) {
    logger.warn('读取接口缓存统计失败:', error)
  }
}

const loadDownloadCacheStats = async (): Promise<void> => {
  try {
    downloadCacheStats.value = await emitter.invoke('download:history:stats')
  } catch (error) {
    logger.warn('读取下载记录缓存统计失败:', error)
  }
}

const loadConvertCacheStats = async (): Promise<void> => {
  try {
    convertCacheStats.value = await emitter.invoke('convert:history:stats')
  } catch (error) {
    logger.warn('读取转换记录缓存统计失败:', error)
  }
}

const clearImageCache = async (): Promise<void> => {
  await emitter.invoke('image-cache:clear')
  clearLoadedImageCache()
  imageCacheStats.value = { files: 0, bytes: 0 }
}

const clearRequestCache = async (): Promise<void> => {
  await emitter.invoke('request-cache:clear')
  requestCacheStats.value = { entries: 0, bytes: 0 }
}

const clearDownloadHistory = async (): Promise<void> => {
  await downloadStore.clearHistory()
  downloadCacheStats.value = { entries: 0, bytes: 0 }
}

const clearConvertHistory = async (): Promise<void> => {
  await convertStore.clearHistory()
  convertCacheStats.value = { entries: 0, bytes: 0 }
}

const onRowClearingChange = (key: CacheKey, clearing: boolean): void => {
  clearingRows.value[key] = clearing
}

const clearAllCaches = async (): Promise<void> => {
  const tasks = [
    { label: '图片缓存', run: clearImageCache },
    { label: '接口缓存', run: clearRequestCache },
    { label: '下载记录缓存', run: clearDownloadHistory },
    { label: '转换记录缓存', run: clearConvertHistory }
  ]
  const results = await Promise.allSettled(tasks.map(task => task.run()))
  const failed = tasks.filter((_, index) => results[index]?.status === 'rejected')
  if (failed.length > 0) {
    const firstRejected = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
    toastError(`部分缓存清理失败：${failed.map(task => task.label).join('、')}`, {
      description: firstRejected ? toErrorMessage(firstRejected.reason) : '请稍后重试'
    })
    return
  }
  toastSuccess('全部缓存已清空')
}

const handleClearAll = async (): Promise<void> => {
  showClearAllDialog.value = false
  if (clearingAll.value) return
  clearingAll.value = true
  try {
    await clearAllCaches()
  } finally {
    clearingAll.value = false
  }
}

const loadCacheStats = (): void => {
  void loadImageCacheStats()
  void loadRequestCacheStats()
  void loadDownloadCacheStats()
  void loadConvertCacheStats()
}

onMounted(loadCacheStats)

onActivated(loadCacheStats)
</script>
