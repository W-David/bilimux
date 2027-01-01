<template>
  <LibraryBrowser
    login-title="登录后查看收藏夹"
    :error="created.error"
    :loading="created.loading"
    @retry="refresh"
    @refresh="refresh"
    @grid-end="onGridEnd">
    <LibraryGridSkeleton
      v-if="created.loading && !created.items.length"
      variant="video"
      :count="6" />
    <div
      v-else-if="!created.items.length"
      class="flex h-full items-center justify-center text-sm text-faint">
      还没有收藏夹
    </div>
    <FavoritesFlatList
      v-else
      :folders="created.items"
      :refresh-token="refreshToken"
      :selected-key="flatSelected?.key || ''"
      :ignore-invalid-videos="ignoreInvalidVideos"
      @select="flatSelected = $event" />

    <template #preview>
      <LibraryPreviewPanel :payload="flatSelected" />
    </template>
  </LibraryBrowser>
</template>

<script setup lang="ts">
import FavoritesFlatList from '@renderer/components/library/FavoritesFlatList.vue'
import LibraryBrowser from '@renderer/components/library/LibraryBrowser.vue'
import LibraryGridSkeleton from '@renderer/components/library/LibraryGridSkeleton.vue'
import LibraryPreviewPanel from '@renderer/components/library/LibraryPreviewPanel.vue'
import { useAuthStore } from '@renderer/store/auth'
import { useLibraryStore } from '@renderer/store/library'
import { usePreferenceStore } from '@renderer/store/preference'
import type { CollectionMedia } from '@shared/types'
import { computed, onActivated, onMounted, ref, watch } from 'vue'

const authStore = useAuthStore()
const libraryStore = useLibraryStore()
const preferenceStore = usePreferenceStore()
const flatSelected = ref<CollectionMedia | null>(null)
const refreshToken = ref(0)
const created = computed(() => libraryStore.created)
const ignoreInvalidVideos = computed(() => preferenceStore.preference['ignore-invalid-videos'])

const loadTab = (): void => {
  if (!authStore.isAuthenticated) return
  if (!preferenceStore.preference['user-info']?.mid) return
  void libraryStore.ensureTab('created')
}

const onGridEnd = (): void => {
  void libraryStore.loadMore('created')
}

const refresh = async (): Promise<void> => {
  await libraryStore.refreshTab('created')
  refreshToken.value += 1
}

watch(() => [authStore.isAuthenticated, preferenceStore.preference['user-info']?.mid] as const, loadTab)

onMounted(loadTab)
onActivated(loadTab)
</script>
