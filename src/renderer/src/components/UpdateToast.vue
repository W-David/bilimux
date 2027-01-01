<script setup lang="ts">
import { ArrowUpCircle as ArrowUpCircleIcon, CircleCheck as CircleCheckIcon } from '@lucide/vue'
import { useUpdateStore } from '@renderer/store/update'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

defineProps<{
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

const title = computed(() => {
  if (phase.value === 'downloading') return '正在下载更新'
  if (phase.value === 'ready') return '新版本已准备好'
  return '发现新版本'
})

const releasePrefix = computed(() => (versionLabel.value ? `${versionLabel.value} 已发布，` : '新版本已发布，'))

const description = computed(() => {
  if (phase.value === 'downloading') {
    return '正在后台下载，完成后可重启应用'
  }
  if (phase.value === 'ready') {
    return versionLabel.value ? `${versionLabel.value} · 重启应用即可完成更新` : '重启应用即可完成更新'
  }
  return ''
})

const ready = computed(() => phase.value === 'ready')
</script>

<template>
  <div
    class="flex w-[356px] items-center gap-3 rounded-2xl border border-white/10 bg-popover px-3 py-2.5 shadow-xl shadow-black/50"
    role="status"
    aria-live="polite">
    <div class="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/5 text-white">
      <svg
        v-if="phase === 'downloading'"
        class="size-5 -rotate-90"
        viewBox="0 0 24 24"
        role="progressbar"
        aria-label="更新下载进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="progress">
        <circle
          cx="12"
          cy="12"
          r="9.1"
          fill="none"
          stroke="currentColor"
          class="text-white/15"
          stroke-width="4" />
        <circle
          cx="12"
          cy="12"
          r="9.1"
          fill="none"
          stroke="currentColor"
          class="update-ring-value text-white"
          stroke-width="4"
          stroke-linecap="round"
          pathLength="100"
          stroke-dasharray="100"
          :stroke-dashoffset="100 - progress" />
      </svg>
      <component
        :is="ready ? CircleCheckIcon : ArrowUpCircleIcon"
        v-else
        class="size-[18px]" />
    </div>

    <div class="min-w-0 flex-1">
      <p class="truncate text-[13px] font-medium leading-[18px] text-foreground">{{ title }}</p>
      <p
        v-if="phase === 'available'"
        class="mt-0.5 truncate text-[11px] leading-4 text-subtle">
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
        v-else
        class="mt-0.5 truncate text-[11px] leading-4 text-subtle">
        {{ description }}
      </p>
    </div>

    <button
      v-if="phase === 'available'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-[11.5px] font-medium text-white transition-colors duration-150 hover:bg-primary/90"
      @click="startDownload">
      更新
    </button>
    <button
      v-else-if="phase === 'ready'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-[11.5px] font-medium text-white transition-colors duration-150 hover:bg-primary/90 disabled:cursor-default disabled:opacity-60"
      :disabled="restarting"
      @click="restartAndInstall">
      {{ restarting ? '重启中…' : '重启' }}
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
