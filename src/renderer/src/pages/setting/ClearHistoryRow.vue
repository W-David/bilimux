<template>
  <div class="flex items-center justify-between gap-4">
    <label class="font-normal">
      {{ label }}
      <span
        v-if="size"
        class="text-gray-300">
        （{{ size }}）
      </span>
    </label>
    <Button
      size="sm"
      variant="outline"
      :disabled="clearing"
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
  clear: () => Promise<void>
}>()

const showDialog = ref(false)
const clearing = ref(false)

const confirm = async (): Promise<void> => {
  showDialog.value = false
  clearing.value = true
  try {
    await props.clear()
    toastSuccess(props.successMessage)
  } catch (error) {
    toastError(toErrorMessage(error))
  } finally {
    clearing.value = false
  }
}
</script>
