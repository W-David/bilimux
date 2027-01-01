<script setup lang="ts">
import { ArrowUpCircle as ArrowUpCircleIcon, CircleCheck as CircleCheckIcon, X as XIcon } from '@lucide/vue'
import { useUpdateStore } from '@renderer/store/update'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

const props = defineProps<{
  isPaused?: boolean
  onCloseToast?: () => void
}>()

const RELEASES_URL = 'https://github.com/W-David/bilimux/releases'
const IS_MOCK_UPDATE = import.meta.env.DEV && import.meta.env.VITE_UPDATE_MOCK === '1'

const updateStore = useUpdateStore()
const { phase, updateVersion, downloadProgress, restarting } = storeToRefs(updateStore)
const { startDownload, restartAndInstall } = updateStore

const progress = computed(() => Math.min(100, Math.max(0, Math.round(downloadProgress.value))))
const normalizedVersion = computed(() => updateVersion.value.replace(/^v/i, ''))
const versionLabel = computed(() => (normalizedVersion.value ? `v${normalizedVersion.value}` : ''))
const releaseUrl = computed(() => {
  if (IS_MOCK_UPDATE || !normalizedVersion.value) return RELEASES_URL
  return `${RELEASES_URL}/tag/v${normalizedVersion.value}`
})
const releasePrefix = computed(() => (versionLabel.value ? `${versionLabel.value} 版本已发布，` : '新版本已发布，'))
const ready = computed(() => phase.value === 'ready')

const handleClose = (): void => {
  props.onCloseToast?.()
}
</script>

<template>
  <div
    class="flex w-[356px] items-center gap-3 rounded-2xl border border-white/10 bg-popover px-3 py-2 shadow-xl shadow-black/50"
    role="status"
    aria-live="polite">
    <div class="flex size-10 shrink-0 items-center justify-center text-white">
      <svg
        v-if="phase === 'downloading'"
        class="size-6 -rotate-90"
        viewBox="0 0 24 24"
        role="progressbar"
        aria-label="更新下载进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="progress">
        <circle
          cx="12"
          cy="12"
          r="9.5"
          fill="none"
          stroke="currentColor"
          class="text-white/15"
          stroke-width="3.4" />
        <circle
          cx="12"
          cy="12"
          r="9.5"
          fill="none"
          stroke="currentColor"
          class="update-ring-value text-white"
          stroke-width="3.4"
          stroke-linecap="round"
          pathLength="100"
          stroke-dasharray="100"
          :stroke-dashoffset="100 - progress" />
      </svg>
      <component
        :is="ready ? CircleCheckIcon : ArrowUpCircleIcon"
        v-else
        class="size-6" />
    </div>

    <div class="min-w-0 flex-1">
      <p
        v-if="phase === 'available'"
        class="truncate text-[15px] font-medium leading-5 text-foreground">
        {{ releasePrefix }}
        <a
          :href="releaseUrl"
          target="_blank"
          rel="noreferrer"
          class="text-primary transition-colors duration-150 hover:text-primary/80 hover:underline">
          详情
        </a>
      </p>
      <p
        v-else-if="phase === 'downloading'"
        class="truncate text-[15px] font-medium leading-5 text-foreground tabular-nums">
        正在下载更新, 请勿关闭应用
      </p>
      <p
        v-else
        class="truncate text-[15px] font-medium leading-5 text-foreground">
        新版本已准备好
      </p>
    </div>

    <button
      v-if="phase === 'available'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/10 px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-white/15"
      @click="startDownload">
      更新
    </button>
    <button
      v-else-if="phase === 'ready'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/10 px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-white/15 disabled:cursor-default disabled:opacity-60"
      :disabled="restarting"
      @click="restartAndInstall">
      {{ restarting ? '重启中…' : '重启' }}
    </button>
    <button
      type="button"
      aria-label="关闭更新提示"
      class="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-white/40 transition-colors duration-150 hover:bg-white/10 hover:text-white/80"
      @click="handleClose">
      <XIcon class="size-3.5" />
    </button>
  </div>
</template>

<style scoped>
.update-ring-value {
  transition: stroke-dashoffset 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

@media (prefers-reduced-motion: reduce) {
  .update-ring-value {
    transition: none;
  }
}
</style>
