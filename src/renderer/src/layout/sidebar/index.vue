<template>
  <div class="h-full min-w-0 overflow-x-hidden bg-secondary">
    <div
      class="h-full min-w-0 flex flex-col items-center px-2 pb-4"
      :class="isMac ? 'pt-(--headbar-height)' : ''">
      <div
        v-if="!isMac"
        class="draggable h-headbar flex w-full shrink-0 items-center justify-center">
        <img
          src="@renderer/assets/bilimux.svg"
          alt=""
          aria-hidden="true"
          class="size-10 pointer-events-none select-none" />
      </div>
      <div class="flex w-full min-w-0 flex-col items-center gap-2">
        <SidebarItem
          v-for="item in menus"
          :key="String(item.name)"
          :to="String(item.name)"
          :badge="item.name === 'tasks' ? activeTaskCount : 0" />
      </div>
      <div class="flex-1"></div>
      <div class="flex w-full min-w-0 flex-col items-center gap-2">
        <Update />
        <button
          type="button"
          class="no-drag w-full min-w-0 cursor-pointer rounded-xl px-1 py-2.5 flex flex-col items-center gap-3 text-gray-400 transition-colors hover:bg-white/5 hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 **:pointer-events-none"
          :aria-label="identityLabel"
          @click="onIdentityClick">
          <Avatar
            v-if="userFace"
            class="size-8">
            <AvatarImage
              :src="toCachedRemoteImageUrl(userFace, 'avatar')"
              alt="" />
            <AvatarFallback>{{ identityInitial }}</AvatarFallback>
          </Avatar>
          <span
            v-else
            class="size-8 flex items-center justify-center rounded-full border border-white/10 bg-[#2a2a2a] text-caption text-gray-300">
            {{ identityInitial }}
          </span>
          <span
            class="block w-full min-w-0 truncate text-center text-xs leading-none"
            :class="authStore.isAuthenticated ? 'text-gray-300' : 'text-pink-400'">
            {{ identityLabel }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import Update from '@renderer/components/Update.vue'
import { useUnifiedTasks } from '@renderer/pages/tasks/unified'
import { getChildMenus } from '@renderer/router/utils'
import { useAuthStore } from '@renderer/store/auth'
import { usePreferenceStore } from '@renderer/store/preference'
import { toCachedRemoteImageUrl } from '@renderer/utils/media'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import SidebarItem from './Item.vue'

const router = useRouter()
const authStore = useAuthStore()
const preferenceStore = usePreferenceStore()
const { active: activeTasks } = useUnifiedTasks()
const isMac = window.electron.process.platform === 'darwin'
const main = router.getRoutes().find(record => record.name === 'main')
const menus = getChildMenus(main)
const activeTaskCount = computed(() => activeTasks.value.length)

const user = computed(() => preferenceStore.preference['user-info'])
const userFace = computed(() => user.value?.face || '')
const identityLabel = computed(() => (authStore.isAuthenticated ? user.value?.uname || '已登录' : '未登录'))
const identityInitial = computed(() => (!authStore.isAuthenticated ? '未' : identityLabel.value.slice(0, 1)))

const onIdentityClick = (): void => {
  if (authStore.isAuthenticated) {
    authStore.openProfile()
    return
  }
  authStore.openLogin()
}
</script>

<style lang="css" scoped></style>
