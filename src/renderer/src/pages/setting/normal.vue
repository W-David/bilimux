<template>
  <div class="flex w-full flex-col gap-6">
    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">启动与窗口</h2>
      <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <label class="text-sm text-foreground">开机自启</label>
          <Switch v-model="preference['open-at-login']" />
        </div>
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <label class="text-sm text-foreground">失焦自动隐藏窗口</label>
          <Switch v-model="preference['auto-hide-window']" />
        </div>
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <label class="text-sm text-foreground">关闭时隐藏到托盘</label>
          <Switch v-model="preference['bind-close-to-hide']" />
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">日志</h2>
      <div class="overflow-hidden rounded-xl border border-border bg-card">
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <div class="flex items-center gap-1">
            <label class="text-sm text-foreground">日志等级</label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    aria-label="查看日志文件"
                    class="flex size-7 cursor-pointer items-center justify-center rounded-md text-faint transition-colors duration-150 hover:bg-white/8 hover:text-foreground"
                    @click="openLog">
                    <ExternalLinkIcon class="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">查看日志文件</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    aria-label="清空日志文件"
                    class="flex size-7 cursor-pointer items-center justify-center rounded-md text-faint transition-colors duration-150 hover:bg-white/8 hover:text-foreground"
                    @click="showClearDialog = true">
                    <Trash2Icon class="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">清空日志文件</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <ToggleGroup
            v-model="preference['log-level']"
            type="single"
            :spacing="0.5"
            class="h-8 shrink-0 rounded-lg border border-border bg-white/4 p-0.5">
            <ToggleGroupItem
              v-for="opt in logLevelOptions"
              :key="opt"
              :value="opt"
              class="h-6.5 min-w-14 rounded-[7px] px-2 text-xs text-faint">
              {{ opt }}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">缓存</h2>
      <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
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
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <div class="overflow-hidden rounded-xl border border-border bg-card">
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <div class="min-w-0 text-sm text-foreground">重置所有设置</div>
          <Button
            size="sm"
            variant="outline"
            class="h-8 shrink-0 px-3 text-xs text-[#c96a6d] hover:text-destructive"
            @click="showResetDialog = true">
            重置
          </Button>
        </div>
      </div>
    </section>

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

    <!-- 重置确认弹窗 -->
    <AlertDialog v-model:open="showResetDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>重置所有设置</AlertDialogTitle>
          <AlertDialogDescription>
            <div class="flex flex-col gap-1">
              <span>将重置：所有设置、登录信息。</span>
              <span>不会删除：已下载的视频文件、下载记录缓存、转换记录缓存。</span>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            @click="resetAll">
            重置
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import { ExternalLink as ExternalLinkIcon, Trash2 as Trash2Icon } from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { useAuthStore } from '@renderer/store/auth'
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
const authStore = useAuthStore()
const { preference } = storeToRefs(store)

const logLevelOptions = ref(['verbose', 'info', 'warn', 'error'])
const showClearDialog = ref(false)
const showResetDialog = ref(false)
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

const resetAll = (): void => {
  showResetDialog.value = false
  authStore.isAuthenticated = false
  emitter.send('reset-preference')
}
</script>

<style scoped></style>
