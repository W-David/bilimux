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
            <div class="min-w-0 flex-1">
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
              <div class="mt-1.5 flex items-center justify-between gap-4">
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-primary transition-colors duration-150 hover:text-primary/80"
                  @click="openAccount">
                  <RefreshCwIcon class="size-3.5" />
                  {{ authStore.isAuthenticated ? '切换或退出账号' : '扫码登录账号' }}
                </button>
                <button
                  v-if="credentialFile.exists"
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-faint transition-colors duration-150 hover:text-foreground"
                  @click="openCredentialFile">
                  <FileKeyIcon class="size-3.5" />
                  打开登录凭证文件
                </button>
              </div>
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
              <CacheSettings v-else-if="section.id === 'setting-cache'" />
              <OtherSettings v-else-if="section.id === 'setting-other'" />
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
  </div>
</template>

<script setup lang="ts">
import { FileKey as FileKeyIcon, RefreshCw as RefreshCwIcon } from '@lucide/vue'
import AboutSettings from '@renderer/pages/About.vue'
import { emitter, ipc } from '@renderer/ipc'
import { useAuthStore } from '@renderer/store/auth'
import { usePreferenceStore } from '@renderer/store/preference'
import { toCachedRemoteImageUrl } from '@renderer/utils/media'
import { openLocalPath } from '@renderer/utils/open-file'
import { toastError } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import logger from 'electron-log/renderer'
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  onUnmounted,
  ref,
  watch
} from 'vue'
import CacheSettings from './cache.vue'
import ConvertSettings from './convert.vue'
import DownloadSettings from './download.vue'
import NormalSettings from './normal.vue'
import OtherSettings from './other.vue'

const SECTIONS = [
  { id: 'setting-general', label: '常规设置' },
  { id: 'setting-convert', label: '视频转换' },
  { id: 'setting-download', label: '视频下载' },
  { id: 'setting-cache', label: '缓存' },
  { id: 'setting-other', label: '其他' },
  { id: 'setting-about', label: '关于' }
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const SCROLL_SPY_OFFSET = 96

const store = usePreferenceStore()
const { fetchPreference } = store
const authStore = useAuthStore()

const sections = SECTIONS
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

const credentialFile = ref({ exists: false, path: '' })

const loadCredentialFile = async (): Promise<void> => {
  try {
    credentialFile.value = await emitter.invoke('auth:credential-file')
  } catch (error) {
    logger.error('获取登录凭证文件信息失败:', error)
    credentialFile.value = { exists: false, path: '' }
  }
}

const openCredentialFile = async (): Promise<void> => {
  await openLocalPath(credentialFile.value.path, '没有找到登录凭证文件')
}

watch(
  () => authStore.isAuthenticated,
  () => {
    void loadCredentialFile()
  }
)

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

const cancelRaf = (): void => {
  if (!rafId) return
  cancelAnimationFrame(rafId)
  rafId = 0
}

onMounted(() => {
  refreshActive()
  void loadCredentialFile()
})
onActivated(() => {
  refreshActive()
  void loadCredentialFile()
})
onDeactivated(cancelRaf)
onBeforeUnmount(cancelRaf)
onUnmounted(() => {
  subscribe()
})
</script>

<style scoped></style>
