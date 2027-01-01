<script setup lang="ts">
import {
  ArrowUpRight as ArrowUpRightIcon,
  BadgeCheck as BadgeCheckIcon,
  Bug as BugIcon,
  Info as InfoIcon,
  Loader2 as Loader2Icon,
  RefreshCw as RefreshCwIcon
} from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { useUpdateStore } from '@renderer/store/update'
import { toastWarn } from '@renderer/utils/toast'
import logger from 'electron-log/renderer'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'

const appVersion = ref('')
const updateStore = useUpdateStore()
const { checking: isChecking } = storeToRefs(updateStore)

const fetchAppVersion = () => {
  emitter
    .invoke('get-app-version')
    .then(version => (appVersion.value = version))
    .catch(e => logger.error(e))
}

const handleCheckUpdate = async () => {
  if (isChecking.value) return

  // 开发模式下跳过更新检查，主动提示用户
  if (import.meta.env.DEV) {
    toastWarn('开发模式暂不支持检查更新', {
      description: '更新仅在打包后的应用中生效，请使用打包后的应用测试'
    })
    return
  }

  await updateStore.checkUpdates({ manual: true })
}

fetchAppVersion()

const versionList = computed(() => [
  {
    key: 'update',
    label: '检查更新',
    value: isChecking.value ? '检查中…' : appVersion.value ? `v${appVersion.value}` : '',
    icon: isChecking.value ? Loader2Icon : RefreshCwIcon,
    spin: isChecking.value,
    action: handleCheckUpdate
  },
  {
    key: 'about',
    label: '关于我们',
    icon: InfoIcon,
    link: 'https://github.com/W-David/bilimux'
  },
  {
    key: 'license',
    label: '开源许可',
    icon: BadgeCheckIcon,
    link: 'https://github.com/W-David/bilimux/blob/main/LICENSE'
  },
  {
    key: 'bug',
    label: '问题反馈',
    icon: BugIcon,
    link: 'https://github.com/W-David/bilimux/issues'
  }
])
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <div class="flex items-center gap-4">
      <img
        src="../assets/bilimux.svg"
        alt="BiliMux"
        class="size-16 shrink-0" />
      <div class="space-y-1">
        <h1 class="text-[28px] font-semibold leading-8 text-foreground">BiliMux</h1>
        <p class="text-sm text-subtle">Bilibili 缓存视频一站式工具箱</p>
      </div>
    </div>

    <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      <component
        :is="item.link ? 'a' : 'button'"
        v-for="item in versionList"
        :key="item.key"
        :href="item.link"
        :target="item.link ? '_blank' : undefined"
        :rel="item.link ? 'noreferrer' : undefined"
        :type="item.link ? undefined : 'button'"
        class="group flex h-13 w-full cursor-pointer items-center gap-3 px-4 text-left transition-colors duration-150 hover:bg-white/4"
        @click="item.action && item.action()">
        <component
          :is="item.icon"
          class="size-4 shrink-0 text-faint transition-colors duration-150 group-hover:text-subtle"
          :class="{ 'animate-spin': item.spin }" />
        <span class="min-w-0 flex-1 text-sm text-foreground">{{ item.label }}</span>
        <span
          v-if="item.value"
          class="shrink-0 font-mono text-xs text-faint tabular-nums">
          {{ item.value }}
        </span>
        <ArrowUpRightIcon
          v-if="item.link"
          class="size-3.5 shrink-0 text-faint transition-colors duration-150 group-hover:text-subtle" />
      </component>
    </div>

    <p class="px-1 text-xs text-faint">
      设计与开发：
      <span class="text-subtle">rushwang</span>
    </p>
  </div>
</template>
