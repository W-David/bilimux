<script setup lang="ts">
import LoginDialog from '@renderer/components/LoginDialog.vue'
import Update from '@renderer/components/Update.vue'
import UserProfileDialog from '@renderer/components/UserProfileDialog.vue'
import { syncLocalHistory } from '@renderer/composables/useHistorySync'
import { onMounted, onUnmounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import Headbar from './headbar/index.vue'
import Sidebar from './sidebar/index.vue'

const SYNC_ROUTE_NAMES = new Set([
  'tasks-all',
  'tasks-active',
  'tasks-complete',
  'library-cache',
  'library-created',
  'library-bangumi',
  'library-cinema'
])

const route = useRoute()

const onFocus = (): void => {
  void syncLocalHistory()
}

const onVisibilityChange = (): void => {
  if (document.visibilityState === 'visible') {
    void syncLocalHistory()
  }
}

watch(
  () => route.name,
  name => {
    if (typeof name === 'string' && SYNC_ROUTE_NAMES.has(name)) {
      void syncLocalHistory()
    }
  }
)

onMounted(() => {
  void syncLocalHistory({ force: true })
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  window.removeEventListener('focus', onFocus)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <TooltipProvider :delay-duration="350">
    <div class="h-full w-full">
      <Update />
      <LoginDialog />
      <UserProfileDialog />
      <div
        class="grid h-full w-full min-w-0"
        :style="{ 'grid-template-columns': 'var(--sidebar-width) 1fr' }">
        <div class="h-full min-w-0 overflow-x-hidden">
          <Sidebar></Sidebar>
        </div>
        <div class="flex h-full min-w-0 flex-col overflow-hidden">
          <Headbar />
          <div class="min-h-0 flex-1 overflow-hidden">
            <RouterView></RouterView>
          </div>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
