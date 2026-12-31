<template>
  <div class="flex h-full min-h-0 flex-col">
    <div
      ref="scrollRef"
      class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
      @scroll.passive="onScroll">
      <div class="mx-auto grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_168px] gap-10 px-8 py-6">
        <div class="min-w-0">
          <!-- 账号信息 -->
          <div class="mb-8 flex items-center gap-4 border-b border-border pb-6">
            <Avatar class="size-16 shrink-0 ring-1 ring-white/10">
              <AvatarImage
                v-if="userFace"
                :src="toCachedRemoteImageUrl(userFace, 'avatar')"
                alt="" />
              <AvatarFallback class="text-lg font-medium">{{ userInitial }}</AvatarFallback>
            </Avatar>
            <div class="min-w-0">
              <div class="flex min-w-0 items-center gap-2">
                <span class="truncate text-lg font-semibold text-foreground">{{ displayName }}</span>
                <span
                  v-if="authStore.isAuthenticated && userLevel !== undefined"
                  class="shrink-0 text-[11px] font-semibold text-primary tabular-nums">
                  LV{{ userLevel }}
                </span>
                <span
                  v-if="authStore.isAuthenticated && vipLabel"
                  class="shrink-0 text-[11px] text-faint">
                  {{ vipLabel }}
                </span>
              </div>
              <button
                type="button"
                class="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-primary transition-colors duration-150 hover:text-primary/80"
                @click="openAccount">
                <RefreshCwIcon class="size-3.5" />
                {{ authStore.isAuthenticated ? '切换或退出账号' : '扫码登录账号' }}
              </button>
            </div>
          </div>

          <div class="flex flex-col gap-10">
            <section
              v-for="section in sections"
              :id="section.id"
              :key="section.id"
              class="scroll-mt-6">
              <h2 class="mb-3 text-base font-semibold text-foreground">{{ section.label }}</h2>
              <NormalSettings v-if="section.id === 'setting-general'" />
              <ConvertSettings v-else-if="section.id === 'setting-convert'" />
              <DownloadSettings v-else-if="section.id === 'setting-download'" />
              <AboutSettings v-else />
            </section>
          </div>
        </div>

        <nav
          class="sticky top-6 self-start"
          aria-label="设置目录">
          <ul class="flex flex-col gap-0.5">
            <li
              v-for="section in sections"
              :key="section.id">
              <button
                type="button"
                class="relative flex h-8 w-full cursor-pointer items-center pl-3 text-left text-[13px] transition-colors duration-150"
                :class="activeId === section.id ? 'font-medium text-primary' : 'text-faint hover:text-subtle'"
                :aria-current="activeId === section.id ? 'true' : undefined"
                @click="scrollTo(section.id)">
                <span
                  class="absolute left-0 top-1/2 h-3.5 w-0.5 -translate-y-1/2 rounded-full bg-primary transition-opacity duration-150"
                  :class="activeId === section.id ? 'opacity-100' : 'opacity-0'"
                  aria-hidden="true" />
                {{ section.label }}
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>

    <!-- 底部操作栏 -->
    <div class="h-16 w-full shrink-0 border-t border-border bg-background/85 backdrop-blur-md">
      <div class="mx-auto flex h-full w-full max-w-5xl items-center justify-end gap-2 px-8">
        <Button
          class="h-8 px-3 text-subtle hover:text-foreground"
          variant="ghost"
          @click="showResetDialog = true">
          重置
        </Button>
        <Button
          class="h-8 px-4"
          @click="save">
          <SaveIcon data-icon="inline-start" />
          保存
        </Button>
      </div>
    </div>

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
            @click="clear">
            重置
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<script setup lang="ts">
import { RefreshCw as RefreshCwIcon, Save as SaveIcon } from '@lucide/vue'
import AboutSettings from '@renderer/pages/About.vue'
import { emitter, ipc } from '@renderer/ipc'
import { useAuthStore } from '@renderer/store/auth'
import { usePreferenceStore } from '@renderer/store/preference'
import { toCachedRemoteImageUrl } from '@renderer/utils/media'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import logger from 'electron-log/renderer'
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, onUnmounted, ref } from 'vue'
import ConvertSettings from './convert.vue'
import DownloadSettings from './download.vue'
import NormalSettings from './normal.vue'

const SECTIONS = [
  { id: 'setting-general', label: '常规设置' },
  { id: 'setting-convert', label: '视频转换' },
  { id: 'setting-download', label: '视频下载' },
  { id: 'setting-about', label: '关于' }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const SCROLL_SPY_OFFSET = 96

const store = usePreferenceStore()
const { fetchPreference, savePreference } = store
const authStore = useAuthStore()

const sections = SECTIONS
const showResetDialog = ref(false)
const scrollRef = ref<HTMLElement | null>(null)
const activeId = ref<SectionId>('setting-general')

const userInfo = computed(() => store.preference['user-info'] ?? null)
const userFace = computed(() => userInfo.value?.face ?? '')
const displayName = computed(() => (authStore.isAuthenticated ? userInfo.value?.uname || '已登录' : '未登录'))
const userInitial = computed(() => displayName.value.slice(0, 1) || '未')
const userLevel = computed(() => userInfo.value?.level_info?.current_level)
const vipLabel = computed(() => {
  if (!authStore.isAuthenticated || !userInfo.value) return ''
  return userInfo.value.vipStatus === 1 ? userInfo.value.vip_label?.text || '大会员' : ''
})

let rafId = 0
let programmaticUntil = 0

const updateActive = (): void => {
  const root = scrollRef.value
  if (!root || Date.now() < programmaticUntil) return
  const rootTop = root.getBoundingClientRect().top
  let current: SectionId = sections[0].id
  for (const section of sections) {
    const el = root.querySelector<HTMLElement>(`#${section.id}`)
    if (!el) continue
    if (el.getBoundingClientRect().top - rootTop <= SCROLL_SPY_OFFSET) current = section.id
  }
  if (root.scrollHeight - root.scrollTop - root.clientHeight <= 4) {
    current = sections[sections.length - 1].id
  }
  activeId.value = current
}

const onScroll = (): void => {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    updateActive()
  })
}

const scrollTo = (id: SectionId): void => {
  const root = scrollRef.value
  const el = root?.querySelector<HTMLElement>(`#${id}`)
  if (!root || !el) return
  activeId.value = id
  programmaticUntil = Date.now() + 500
  const top = root.scrollTop + el.getBoundingClientRect().top - root.getBoundingClientRect().top - 12
  root.scrollTo({ top, behavior: 'smooth' })
}

const refreshActive = (): void => {
  programmaticUntil = 0
  void nextTick(updateActive)
}

const openAccount = (): void => {
  if (authStore.isAuthenticated) {
    authStore.openProfile()
    return
  }
  authStore.openLogin()
}

const subscribe = ipc.on('fetch-preference', async () => {
  try {
    await fetchPreference()
  } catch (error) {
    logger.error(error)
    toastError(toErrorMessage(error))
  }
})

const save = (): void => {
  savePreference()
  toastSuccess('设置已保存')
}

const clear = (): void => {
  showResetDialog.value = false
  authStore.isAuthenticated = false
  emitter.send('reset-preference')
}

const cancelRaf = (): void => {
  if (!rafId) return
  cancelAnimationFrame(rafId)
  rafId = 0
}

onMounted(refreshActive)
onActivated(refreshActive)
onDeactivated(cancelRaf)
onBeforeUnmount(cancelRaf)
onUnmounted(() => {
  subscribe()
})
</script>

<style scoped></style>
