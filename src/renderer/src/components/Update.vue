<script setup lang="ts">
import { useUpdateStore } from '@renderer/store/update'
import { storeToRefs } from 'pinia'
import { onMounted, onUnmounted } from 'vue'

const updateStore = useUpdateStore()
const { updateAvailable, updateDownloaded, downloading, downloadProgress } = storeToRefs(updateStore)
const { startDownload, quitAndInstall, init, destroy } = updateStore

onMounted(() => {
  init()
})

onUnmounted(() => {
  destroy()
})
</script>

<template>
  <div
    v-if="updateAvailable"
    class="no-drag fixed bottom-4 z-50 h-8 w-28 select-none left-[calc(var(--sidebar-width)+1rem)]">
    <div
      class="relative flex h-full w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full border border-primary/30 bg-primary/10 text-xs font-medium text-primary transition-colors duration-150 hover:bg-primary/15"
      :class="{ 'pointer-events-none border-transparent': downloading }">
      <div
        v-if="downloading"
        class="absolute inset-0 origin-left bg-primary/20"
        :style="{ transform: `scaleX(${Math.min(100, Math.max(0, downloadProgress)) / 100})` }"></div>

      <div
        v-if="downloading"
        class="relative text-foreground tabular-nums">
        <span>下载中</span>
      </div>

      <div
        v-else
        class="relative">
        <span
          v-if="updateDownloaded"
          @click="quitAndInstall">
          重启安装
        </span>

        <span
          v-else
          @click="startDownload">
          新版本可用
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Add any specific animations or transitions if needed */
</style>
