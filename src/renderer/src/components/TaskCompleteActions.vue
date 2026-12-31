<template>
  <TaskActionBar>
    <DeleteTaskDialog
      :title="deleteTitle"
      :description="deleteDescription"
      :file-option-label="fileOptionLabel"
      @confirm="emit('delete', $event)">
      <button
        type="button"
        aria-label="删除任务"
        :disabled="!canDelete"
        class="group flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
        <Trash2Icon class="size-4 text-subtle transition-colors duration-150 group-hover:text-destructive" />
      </button>
    </DeleteTaskDialog>
    <button
      type="button"
      aria-label="打开文件所在位置"
      :disabled="!canReveal"
      class="group flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
      @click="emit('reveal')">
      <FolderOpenIcon class="size-4 text-subtle transition-colors duration-150 group-hover:text-foreground" />
    </button>
    <button
      type="button"
      aria-label="文件详情"
      class="group flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/8"
      @click="emit('details')">
      <InfoIcon class="size-4 text-subtle transition-colors duration-150 group-hover:text-foreground" />
    </button>
    <button
      v-if="canPlay"
      type="button"
      aria-label="打开文件"
      class="group flex size-6 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 hover:bg-white/8"
      @click="emit('play')">
      <CirclePlayIcon class="size-4 text-subtle transition-colors duration-150 group-hover:text-foreground" />
    </button>
    <slot
      v-else
      name="fail" />
  </TaskActionBar>
</template>

<script setup lang="ts">
import {
  CirclePlay as CirclePlayIcon,
  FolderOpen as FolderOpenIcon,
  Info as InfoIcon,
  Trash2 as Trash2Icon
} from '@lucide/vue'
import TaskActionBar from '@renderer/components/TaskActionBar.vue'

withDefaults(
  defineProps<{
    deleteTitle: string
    deleteDescription: string
    fileOptionLabel?: string
    canDelete?: boolean
    canReveal?: boolean
    canPlay?: boolean
  }>(),
  {
    fileOptionLabel: '同时删除视频文件',
    canDelete: true,
    canReveal: false,
    canPlay: false
  }
)

const emit = defineEmits<{
  delete: [deleteFile: boolean]
  reveal: []
  details: []
  play: []
}>()
</script>
