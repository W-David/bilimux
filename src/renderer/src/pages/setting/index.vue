<template>
  <div class="mx-auto h-full w-full flex flex-col text-sm">
    <!-- 分组视图（KeepAlive 缓存） -->
    <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      <RouterView v-slot="{ Component, route: currentRoute }">
        <Transition
          :name="route.meta.transition || 'fade'"
          mode="out-in"
          appear>
          <KeepAlive>
            <component
              :is="Component"
              :key="currentRoute.name"></component>
          </KeepAlive>
        </Transition>
      </RouterView>
    </div>

    <!-- 底部操作栏 -->
    <div
      v-if="route.name !== 'prefer-about'"
      class="h-16 w-full shrink-0 border-t border-border bg-background/85 backdrop-blur-md">
      <div class="mx-auto flex h-full w-full max-w-3xl items-center justify-end gap-2 px-8">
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
import { Save as SaveIcon } from '@lucide/vue'
import { emitter, ipc } from '@renderer/ipc'
import { useAuthStore } from '@renderer/store/auth'
import { usePreferenceStore } from '@renderer/store/preference'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import logger from 'electron-log/renderer'
import { onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'

const store = usePreferenceStore()
const { fetchPreference, savePreference } = store
const authStore = useAuthStore()
const route = useRoute()

const showResetDialog = ref(false)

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

onUnmounted(() => {
  subscribe()
})
</script>

<style scoped></style>
