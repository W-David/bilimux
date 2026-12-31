<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-4 py-4">
    <div class="flex items-center justify-between">
      <label class="font-normal">开机自启</label>
      <Switch v-model="preference['open-at-login']" />
    </div>
    <div class="flex items-center justify-between">
      <label class="font-normal">失焦自动隐藏窗口</label>
      <Switch v-model="preference['auto-hide-window']" />
    </div>
    <div class="flex items-center justify-between">
      <label class="font-normal">关闭时隐藏到托盘</label>
      <Switch v-model="preference['bind-close-to-hide']" />
    </div>
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-1.5">
        <label class="font-normal">日志等级</label>
        <Tooltip>
          <TooltipTrigger as-child>
            <button
              type="button"
              aria-label="查看日志文件"
              class="inline-flex size-5 cursor-pointer items-center justify-center rounded text-gray-400 transition-colors hover:text-pink-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
              @click="openLog">
              <ExternalLinkIcon class="size-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">查看日志文件</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger as-child>
            <button
              type="button"
              aria-label="清空日志文件"
              class="inline-flex size-5 cursor-pointer items-center justify-center rounded text-gray-400 transition-colors hover:text-pink-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
              @click="showClearDialog = true">
              <Trash2Icon class="size-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">清空日志文件</TooltipContent>
        </Tooltip>
      </div>
      <ToggleGroup
        v-model="preference['log-level']"
        type="single"
        size="sm">
        <ToggleGroupItem
          v-for="opt in logLevelOptions"
          :key="opt"
          :value="opt">
          {{ opt }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>

    <ClearHistoryRow
      label="图片缓存"
      :size="imageCacheSize"
      dialog-title="清空图片缓存"
      dialog-description="确定要清空本地磁盘中的封面图片缓存吗？清空后需要重新联网加载。"
      success-message="图片缓存已清空"
      :clear="clearImageCache" />

    <ClearHistoryRow
      label="接口缓存"
      :size="requestCacheSize"
      dialog-title="清空接口缓存"
      dialog-description="确定要清空本地接口缓存吗？清空后需要重新联网请求接口数据。"
      success-message="接口缓存已清空"
      :clear="clearRequestCache" />

    <!-- 清空日志确认弹窗 -->
    <AlertDialog v-model:open="showClearDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>清空日志</AlertDialogTitle>
          <AlertDialogDescription>确定要清空当前日志文件吗？此操作不可恢复。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            @click="handleClearLog">
            清空日志
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import { ExternalLink as ExternalLinkIcon, Trash2 as Trash2Icon } from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { usePreferenceStore } from '@renderer/store/preference'
import { clearLoadedImageCache } from '@renderer/utils/image-cache'
import { formatFileSize } from '@renderer/utils/media'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import type { ImageCacheStats, RequestCacheStats } from '@shared/types'
import logger from 'electron-log/renderer'
import { storeToRefs } from 'pinia'
import { computed, onActivated, onMounted, ref } from 'vue'
import ClearHistoryRow from './ClearHistoryRow.vue'

const store = usePreferenceStore()
const { preference } = storeToRefs(store)

const logLevelOptions = ref(['verbose', 'info', 'warn', 'error'])
const showClearDialog = ref(false)
const cacheStats = ref<ImageCacheStats | null>(null)
const requestCacheStats = ref<RequestCacheStats | null>(null)

const formatCacheSize = (bytes: number): string => formatFileSize(bytes) || '暂无'

const imageCacheSize = computed(() => (cacheStats.value ? formatCacheSize(cacheStats.value.bytes) : ''))

const requestCacheSize = computed(() => (requestCacheStats.value ? formatCacheSize(requestCacheStats.value.bytes) : ''))

const loadImageCacheStats = async (): Promise<void> => {
  try {
    cacheStats.value = await emitter.invoke('image-cache:stats')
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

const clearImageCache = async (): Promise<void> => {
  await emitter.invoke('image-cache:clear')
  clearLoadedImageCache()
  cacheStats.value = { files: 0, bytes: 0 }
}

const clearRequestCache = async (): Promise<void> => {
  await emitter.invoke('request-cache:clear')
  requestCacheStats.value = { entries: 0, bytes: 0 }
}

onMounted(() => {
  void loadImageCacheStats()
  void loadRequestCacheStats()
})

onActivated(() => {
  void loadImageCacheStats()
  void loadRequestCacheStats()
})

const openLog = async (): Promise<void> => {
  const err = await emitter.invoke('open-log-file')
  if (err) {
    logger.error(err)
    toastError(err)
  }
}

const handleClearLog = async (): Promise<void> => {
  showClearDialog.value = false
  try {
    const ok = await emitter.invoke('clear-log-file')
    if (ok) {
      toastSuccess('日志已清空')
    } else {
      toastError('清空日志失败')
    }
  } catch (error) {
    logger.error('清空日志失败:', error)
    toastError(toErrorMessage(error))
  }
}
</script>

<style scoped></style>
