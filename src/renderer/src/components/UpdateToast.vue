<script setup lang="ts">
import { ArrowUpCircle as ArrowUpCircleIcon, CircleCheck as CircleCheckIcon } from '@lucide/vue'
import { useUpdateStore } from '@renderer/store/update'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

defineProps<{
  isPaused?: boolean
  onCloseToast?: () => void
}>()

const updateStore = useUpdateStore()
const { phase, updateVersion, downloadProgress, restarting } = storeToRefs(updateStore)
const { startDownload, restartAndInstall } = updateStore

const progress = computed(() => Math.min(100, Math.max(0, Math.round(downloadProgress.value))))
const versionLabel = computed(() => (updateVersion.value ? `v${updateVersion.value}` : ''))

const title = computed(() => {
  if (phase.value === 'downloading') return '正在下载更新'
  if (phase.value === 'ready') return '新版本已准备好'
  return '发现新版本'
})

const description = computed(() => {
  if (phase.value === 'downloading') {
    return '正在后台下载，完成后可重启应用'
  }
  if (phase.value === 'ready') {
    return versionLabel.value ? `${versionLabel.value} · 重启应用即可完成更新` : '重启应用即可完成更新'
  }
  return versionLabel.value ? `${versionLabel.value} 已发布，在应用内完成更新` : '点击更新，在应用内完成下载'
})

const ready = computed(() => phase.value === 'ready')
</script>

<template>
  <div
    class="flex w-[356px] items-center gap-3 rounded-2xl border border-white/10 bg-popover px-3 py-2.5 shadow-xl shadow-black/50"
    role="status"
    aria-live="polite">
    <div
      v-if="phase === 'downloading'"
      class="relative flex size-9 shrink-0 items-center justify-center">
      <svg
        class="size-9 -rotate-90"
        viewBox="0 0 36 36"
        role="progressbar"
        aria-label="更新下载进度"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="progress">
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill="none"
          stroke="currentColor"
          class="text-white/10"
          stroke-width="2.5" />
        <circle
          cx="18"
          cy="18"
          r="15.5"
          fill="none"
          stroke="currentColor"
          class="update-ring-value text-primary"
          stroke-width="2.5"
          stroke-linecap="round"
          pathLength="100"
          stroke-dasharray="100"
          :stroke-dashoffset="100 - progress" />
      </svg>
      <span
        class="absolute inset-0 flex items-center justify-center text-[9px] font-medium leading-none text-foreground tabular-nums">
        {{ progress }}%
      </span>
    </div>
    <div
      v-else
      class="flex size-9 shrink-0 items-center justify-center rounded-xl"
      :class="ready ? 'bg-[#4cc38a]/10 text-[#4cc38a]' : 'bg-primary/10 text-primary'">
      <component
        :is="ready ? CircleCheckIcon : ArrowUpCircleIcon"
        class="size-[18px]" />
    </div>

    <div class="min-w-0 flex-1">
      <p class="truncate text-[13px] font-medium leading-[18px] text-foreground">{{ title }}</p>
      <p class="mt-0.5 truncate text-[11px] leading-4 text-subtle">{{ description }}</p>
    </div>

    <button
      v-if="phase === 'available'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-[11.5px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90"
      @click="startDownload">
      更新
    </button>
    <button
      v-else-if="phase === 'ready'"
      type="button"
      class="inline-flex h-7 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-[11.5px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary/90 disabled:cursor-default disabled:opacity-60"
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
