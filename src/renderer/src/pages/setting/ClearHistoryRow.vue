<template>
  <div
    class="flex h-13 items-center justify-between gap-4 rounded-sm px-3 transition-colors duration-150 hover:bg-white/4">
    <div class="min-w-0 flex items-center gap-1.5 text-sm text-foreground">
      <span class="truncate">{{ label }}</span>
      <span
        v-if="size"
        class="shrink-0 text-xs text-faint tabular-nums">
        （{{ size }}）
      </span>
    </div>
    <Button
      size="sm"
      variant="outline"
      class="h-8 shrink-0 rounded-sm px-3 text-xs"
      :disabled="clearing || disabled"
      @click="showDialog = true">
      <Spinner
        v-if="clearing"
        data-icon="inline-start" />
      <Trash2Icon
        v-else
        data-icon="inline-start" />
      <span>清空</span>
    </Button>
  </div>

  <AlertDialog v-model:open="showDialog">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ dialogTitle }}</AlertDialogTitle>
        <AlertDialogDescription>{{ dialogDescription }}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>取消</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          :disabled="disabled"
          @click="confirm">
          清空
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
import { Trash2 as Trash2Icon } from '@lucide/vue'
import { toastError, toastSuccess } from '@renderer/utils/toast'
import { toErrorMessage } from '@shared/error'
import { ref } from 'vue'

const props = defineProps<{
  label: string
  size?: string
  dialogTitle: string
  dialogDescription: string
  successMessage: string
  disabled?: boolean
  clear: () => Promise<void>
}>()

const emit = defineEmits<{
  'clearing-change': [clearing: boolean]
}>()

const showDialog = ref(false)
const clearing = ref(false)

const confirm = async (): Promise<void> => {
  if (props.disabled) return
  showDialog.value = false
  clearing.value = true
  emit('clearing-change', true)
  try {
    await props.clear()
    toastSuccess(props.successMessage)
  } catch (error) {
    toastError(toErrorMessage(error))
  } finally {
    clearing.value = false
    emit('clearing-change', false)
  }
}
</script>
