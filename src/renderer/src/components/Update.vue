<script setup lang="ts">
import { useUpdateStore } from '@renderer/store/update'
import { storeToRefs } from 'pinia'
import { computed, onMounted, onUnmounted } from 'vue'

const updateStore = useUpdateStore()
const { updateAvailable, updateDownloaded, downloading, downloadProgress, updateVersion } = storeToRefs(updateStore)
const { startDownload, quitAndInstall, init, destroy } = updateStore

const versionSuffix = computed(() => (updateVersion.value ? ` v${updateVersion.value}` : ''))

const buttonLabel = computed(() => {
  if (downloading.value) return `下载 ${downloadProgress.value}%`
  if (updateDownloaded.value) return '重启安装'
  return '更新可用'
})

const tooltipText = computed(() => {
  if (downloading.value) return `正在下载新版本${versionSuffix.value}（${downloadProgress.value}%）`
  if (updateDownloaded.value) return `新版本${versionSuffix.value}已就绪，点击重启安装`
  return `发现新版本${versionSuffix.value}，点击更新`
})

const onAction = (): void => {
  if (downloading.value) return
  if (updateDownloaded.value) {
    void quitAndInstall()
    return
  }
  void startDownload()
}

onMounted(() => {
  init()
})

onUnmounted(() => {
  destroy()
})
</script>

<template>
  <Tooltip v-if="updateAvailable">
    <TooltipTrigger as-child>
      <button
        type="button"
        :disabled="downloading"
        :aria-label="tooltipText"
        class="no-drag relative flex h-8 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-pink-400/35 bg-pink-400/10 px-1.5 text-2xs font-medium text-pink-300 transition-colors hover:border-pink-400/70 hover:bg-pink-400/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 disabled:cursor-default disabled:hover:border-pink-400/35"
        @click="onAction">
        <span
          v-if="downloading"
          class="pointer-events-none absolute inset-y-0 left-0 bg-pink-400/30 transition-[width] duration-200"
          :style="{ width: `${downloadProgress}%` }"
          aria-hidden="true" />
        <span
          class="relative z-10 truncate tabular-nums"
          :class="downloading ? 'text-[#f6f6f6]' : ''">
          {{ buttonLabel }}
        </span>
      </button>
    </TooltipTrigger>
    <TooltipContent side="right">{{ tooltipText }}</TooltipContent>
  </Tooltip>
</template>
