<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-4 py-4">
    <PathField
      v-model="preference['convert-config'].cachePath"
      label="缓存目录 (B站下载目录)"
      placeholder="选择缓存目录" />
    <PathField
      v-model="preference['convert-config'].outputDir"
      label="输出目录"
      placeholder="选择输出目录" />
    <PathField
      :model-value="preference['convert-config'].gpacBinPath"
      label="内置 GPAC (MP4Box) 路径"
      placeholder="系统默认路径"
      disabled
      action="reveal">
      <template #label-extra>
        <Tooltip>
          <TooltipTrigger as-child>
            <button
              type="button"
              aria-label="检测 MP4Box 是否正常"
              class="inline-flex size-5 cursor-pointer items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60"
              :class="[isValidEngine ? 'text-green-400' : 'text-red-400']"
              @click="checkMp4Box(true)">
              <ZapIcon class="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">检测 MP4Box 是否正常</TooltipContent>
        </Tooltip>
      </template>
    </PathField>

    <ConcurrentSelect
      v-model="preference['convert-config'].concurrent"
      label="并行转换数"
      placeholder="选择并行转换数" />

    <div class="flex items-center justify-between">
      <label class="font-normal">替换重名文件</label>
      <Switch v-model="preference['convert-config'].replaceExisting" />
    </div>

    <ClearHistoryRow
      label="转换记录缓存"
      :size="convertCacheSize"
      dialog-title="清空转换记录缓存"
      dialog-description="确定要清空全部转换记录缓存吗？此操作不可恢复。"
      success-message="转换记录缓存已清空"
      :clear="clearConvertHistory" />
  </div>
</template>

<script setup lang="ts">
import { Zap as ZapIcon } from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { useConvertStore } from '@renderer/store/convert'
import { usePreferenceStore } from '@renderer/store/preference'
import { formatFileSize } from '@renderer/utils/media'
import { showToast } from '@renderer/utils/toast'
import type { HistoryCacheStats } from '@shared/types'
import logger from 'electron-log/renderer'
import { storeToRefs } from 'pinia'
import { computed, onActivated, onMounted, ref } from 'vue'
import ClearHistoryRow from './ClearHistoryRow.vue'
import ConcurrentSelect from './ConcurrentSelect.vue'
import PathField from './PathField.vue'

const convertStore = useConvertStore()
const store = usePreferenceStore()
const { preference } = storeToRefs(store)

const isValidEngine = ref(true)
const convertCacheStats = ref<HistoryCacheStats | null>(null)

const convertCacheSize = computed(() => {
  if (!convertCacheStats.value) return ''
  return formatFileSize(convertCacheStats.value.bytes) || '暂无'
})

const loadConvertCacheStats = async (): Promise<void> => {
  try {
    convertCacheStats.value = await emitter.invoke('convert:history:stats')
  } catch (error) {
    logger.warn('读取转换记录缓存统计失败:', error)
  }
}

const clearConvertHistory = async (): Promise<void> => {
  await convertStore.clearHistory()
  convertCacheStats.value = { entries: 0, bytes: 0 }
}

onMounted(() => {
  void loadConvertCacheStats()
  void checkMp4Box(false)
})

onActivated(() => {
  void loadConvertCacheStats()
})

const checkMp4Box = async (toastShow?: boolean): Promise<void> => {
  const isValid = await emitter.invoke('check-engine')
  isValidEngine.value = isValid
  if (toastShow) {
    showToast(isValid ? 'success' : 'error', isValid ? 'MP4Box 检测正常' : '未检测到可用的 MP4Box')
  }
}
</script>
