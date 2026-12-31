<template>
  <div class="h-full min-w-0 overflow-x-hidden border-r border-border bg-sidebar">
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
      <div class="flex w-full min-w-0 flex-col items-center gap-1">
        <SidebarItem
          v-for="item in primaryMenus"
          :key="String(item.name)"
          :to="String(item.name)" />
      </div>
      <div class="flex-1"></div>
      <div class="flex w-full min-w-0 flex-col items-center gap-1">
        <button
          v-if="authStore.isAuthenticated"
          type="button"
          class="no-drag size-10 shrink-0 cursor-pointer overflow-hidden rounded-full outline-none transition-shadow duration-150 hover:ring-2 hover:ring-white/15 focus-visible:ring-2 focus-visible:ring-primary/60 active:ring-2 active:ring-white/25 **:pointer-events-none"
          :aria-label="identityLabel"
          @click="openProfile">
          <Avatar
            v-if="userFace"
            class="size-10">
            <AvatarImage
              :src="toCachedRemoteImageUrl(userFace, 'avatar')"
              alt="" />
            <AvatarFallback>{{ identityInitial }}</AvatarFallback>
          </Avatar>
          <span
            v-else
            class="size-10 flex items-center justify-center rounded-full border border-border bg-white/6 text-sm font-medium text-subtle">
            {{ identityInitial }}
          </span>
        </button>
        <SidebarItem
          v-if="secondaryMenu"
          :to="String(secondaryMenu.name)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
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
const isMac = window.electron.process.platform === 'darwin'
const main = router.getRoutes().find(record => record.name === 'main')
const menus = getChildMenus(main)

const primaryMenus = menus.filter(item => String(item.name) !== 'prefer')
const secondaryMenu = menus.find(item => String(item.name) === 'prefer')

const user = computed(() => preferenceStore.preference['user-info'])
const userFace = computed(() => user.value?.face || '')
const identityLabel = computed(() => user.value?.uname || '已登录')
const identityInitial = computed(() => identityLabel.value.slice(0, 1) || '未')

const openProfile = (): void => {
  authStore.openProfile()
}
</script>

<style lang="css" scoped></style>
