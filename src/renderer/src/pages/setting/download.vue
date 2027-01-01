<template>
  <div class="flex w-full flex-col gap-6">
    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">目录</h2>
      <div class="overflow-hidden rounded-xl border border-border bg-card">
        <PathField
          v-model="preference['download-config'].outputDir"
          label="输出目录"
          placeholder="选择输出目录" />
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">下载</h2>
      <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <label class="text-sm text-foreground">下载清晰度</label>
          <Select
            :model-value="qnValue"
            @update:model-value="onQnChange">
            <SelectTrigger class="h-8 w-44 text-xs">
              <SelectValue placeholder="选择清晰度" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  v-for="option in DOWNLOAD_QN_OPTIONS"
                  :key="option.qn"
                  :value="String(option.qn)">
                  {{ option.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div class="flex h-13 items-center justify-between gap-4 px-4">
          <label class="text-sm text-foreground">编码偏好</label>
          <Select
            :model-value="codecValue"
            @update:model-value="onCodecChange">
            <SelectTrigger class="h-8 w-44 text-xs">
              <SelectValue placeholder="选择编码" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem
                  v-for="option in DOWNLOAD_CODEC_OPTIONS"
                  :key="option.value"
                  :value="option.value">
                  {{ option.label }}
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <ConcurrentSelect
          v-model="preference['download-config'].concurrent"
          label="同时下载数量"
          placeholder="选择同时下载数量"
          :options="DOWNLOAD_TASK_OPTIONS"
          :clamp-value="clampDownloadTaskCount" />
        <ConcurrentSelect
          v-model="preference['download-config'].concurrentThreads"
          label="并发线程数"
          placeholder="选择并发线程数"
          :options="DOWNLOAD_THREAD_OPTIONS"
          :clamp-value="clampDownloadThreads" />
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h2 class="px-1 text-xs font-medium text-faint">缓存</h2>
      <div class="overflow-hidden rounded-xl border border-border bg-card">
        <ClearHistoryRow
          label="下载记录缓存"
          :size="downloadCacheSize"
          dialog-title="清空下载记录缓存"
          dialog-description="确定要清空全部下载记录缓存吗？此操作不可恢复。"
          success-message="下载记录缓存已清空"
          :clear="clearDownloadHistory" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { emitter } from '@renderer/ipc'
import { useDownloadStore } from '@renderer/store/download'
import { usePreferenceStore } from '@renderer/store/preference'
import { formatFileSize } from '@renderer/utils/media'
import { clampDownloadCodec, clampDownloadQn, DOWNLOAD_CODEC_OPTIONS, DOWNLOAD_QN_OPTIONS } from '@shared/download'
import {
  clampDownloadTaskCount,
  clampDownloadThreads,
  DOWNLOAD_TASK_OPTIONS,
  DOWNLOAD_THREAD_OPTIONS
} from '@shared/concurrent'
import type { HistoryCacheStats } from '@shared/types'
import logger from 'electron-log/renderer'
import { storeToRefs } from 'pinia'
import { computed, onActivated, onMounted, ref } from 'vue'
import ClearHistoryRow from './ClearHistoryRow.vue'
import ConcurrentSelect from './ConcurrentSelect.vue'
import PathField from './PathField.vue'

const downloadStore = useDownloadStore()
const store = usePreferenceStore()
const { preference } = storeToRefs(store)

const qnValue = computed(() => String(clampDownloadQn(preference.value['download-config'].qn)))
const codecValue = computed(() => clampDownloadCodec(preference.value['download-config'].codec))

const downloadCacheStats = ref<HistoryCacheStats | null>(null)

const downloadCacheSize = computed(() => {
  if (!downloadCacheStats.value) return ''
  return formatFileSize(downloadCacheStats.value.bytes) || '暂无'
})

const loadDownloadCacheStats = async (): Promise<void> => {
  try {
    downloadCacheStats.value = await emitter.invoke('download:history:stats')
  } catch (error) {
    logger.warn('读取下载记录缓存统计失败:', error)
  }
}

const clearDownloadHistory = async (): Promise<void> => {
  await downloadStore.clearHistory()
  downloadCacheStats.value = { entries: 0, bytes: 0 }
}

onMounted(() => {
  void loadDownloadCacheStats()
})

onActivated(() => {
  void loadDownloadCacheStats()
})

const onQnChange = (value: string | number): void => {
  preference.value['download-config'].qn = clampDownloadQn(value)
}

const onCodecChange = (value: string | number): void => {
  preference.value['download-config'].codec = clampDownloadCodec(value)
}
</script>
