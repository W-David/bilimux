<template>
  <AlertDialog @update:open="onOpenChange">
    <Tooltip v-if="tooltip">
      <TooltipTrigger as-child>
        <AlertDialogTrigger as-child>
          <slot />
        </AlertDialogTrigger>
      </TooltipTrigger>
      <TooltipContent side="top">{{ tooltip }}</TooltipContent>
    </Tooltip>
    <AlertDialogTrigger
      v-else
      as-child>
      <slot />
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{{ title }}</AlertDialogTitle>
        <AlertDialogDescription>{{ description }}</AlertDialogDescription>
      </AlertDialogHeader>
      <Field
        v-if="fileOptionLabel"
        orientation="horizontal">
        <Checkbox
          :id="checkboxId"
          v-model="deleteFile" />
        <FieldLabel
          :for="checkboxId"
          class="font-normal">
          {{ fileOptionLabel }}
        </FieldLabel>
      </Field>
      <AlertDialogFooter>
        <AlertDialogCancel>取消</AlertDialogCancel>
        <AlertDialogAction
          variant="destructive"
          @click="emit('confirm', deleteFile)">
          {{ confirmLabel }}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>

<script setup lang="ts">
import { ref, useId } from 'vue'

const props = withDefaults(
  defineProps<{
    title: string
    description: string
    confirmLabel?: string
    tooltip?: string
    fileOptionLabel?: string
    defaultDeleteFile?: boolean
  }>(),
  {
    confirmLabel: '删除',
    tooltip: '',
    fileOptionLabel: '',
    defaultDeleteFile: false
  }
)

const emit = defineEmits<{
  (e: 'confirm', deleteFile: boolean): void
}>()

const checkboxId = useId()
const deleteFile = ref(props.defaultDeleteFile)

const onOpenChange = (open: boolean): void => {
  if (open) deleteFile.value = props.defaultDeleteFile
}
</script>
