<template>
  <RouterView />
  <Toaster
    theme="dark"
    rich-colors
    :close-button="false"
    :offset="{ top: '76px', right: '24px' }" />
</template>

<script setup lang="ts">
import UpdateToast from '@renderer/components/UpdateToast.vue'
import { Toaster } from '@renderer/components/ui/sonner'
import { useUpdateStore } from '@renderer/store/update'
import { onMounted, onUnmounted, watch } from 'vue'
import { ExternalToast, toast } from 'vue-sonner'
import { mittbus } from './ipc'

const UPDATE_TOAST_ID = 'update-available'
const updateStore = useUpdateStore()
let updateToastVisible = false

watch(
  () => [updateStore.phase, updateStore.toastSeq] as const,
  ([phase]) => {
    const active = phase !== 'idle'
    if (active && !updateToastVisible) {
      updateToastVisible = true
      toast.custom(UpdateToast, {
        id: UPDATE_TOAST_ID,
        duration: Infinity,
        dismissible: true,
        position: 'top-right',
        onDismiss: () => {
          updateToastVisible = false
        }
      })
    } else if (!active && updateToastVisible) {
      updateToastVisible = false
      toast.dismiss(UPDATE_TOAST_ID)
    }
  },
  { immediate: true }
)

mittbus.on('toast:add', ({ severity = 'info', message, data }) => {
  const _data = data ? data : ({ position: 'top-right' } as ExternalToast)
  if (severity === 'success') toast.success(message, _data)
  else if (severity === 'warn') toast.warning(message, _data)
  else if (severity === 'error') toast.error(message, _data)
  else toast(message, _data)
})

onMounted(() => {
  updateStore.init()
})

onUnmounted(() => {
  updateStore.destroy()
  toast.dismiss()
  mittbus.all && mittbus.all.clear()
})
</script>

<style scoped></style>
