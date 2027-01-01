<template>
  <DialogRoot
    :open="open"
    @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay
        class="data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
      <DialogContent
        class="data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right border-border bg-panel/95 fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-100 flex-col border-l p-0 outline-none duration-200 backdrop-blur-md">
        <header class="flex items-center justify-between border-b border-border px-5 py-4">
          <DialogTitle class="text-[15px] font-semibold text-foreground">{{ title }}</DialogTitle>
          <DialogClose as-child>
            <button
              type="button"
              aria-label="关闭详情"
              class="flex size-7 cursor-pointer items-center justify-center rounded-full text-subtle transition-colors duration-150 hover:bg-white/8 hover:text-foreground">
              <XIcon class="size-4" />
            </button>
          </DialogClose>
        </header>

        <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4">
          <table class="w-full">
            <tbody>
              <tr
                v-for="row in rows"
                :key="row.label"
                class="border-b border-border last:border-0">
                <td class="w-24 py-2.5 pr-3 align-top whitespace-nowrap text-faint text-xs">
                  {{ row.label }}
                </td>
                <td class="py-2.5 text-right break-all text-[13px] leading-5 text-subtle tabular-nums">
                  <span
                    v-if="row.avatar"
                    class="inline-flex max-w-full items-center justify-end gap-1.5 align-middle">
                    <UserAvatar
                      :src="row.avatar"
                      size="xs" />
                    <span class="break-all">{{ row.value }}</span>
                  </span>
                  <template v-else>{{ row.value }}</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div
          v-if="folderPath"
          class="border-t border-border px-5 py-3">
          <button
            type="button"
            class="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-white/3 text-xs font-medium text-subtle transition-colors duration-150 hover:bg-white/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            @click="openFolder">
            <FolderOpenIcon class="size-3.5" />
            打开文件夹
          </button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<script setup lang="ts">
import { FolderOpen as FolderOpenIcon, X as XIcon } from '@lucide/vue'
import type { TaskDetailRow } from '@renderer/components/taskDetails'
import UserAvatar from '@renderer/components/UserAvatar.vue'
import { revealLocalPath } from '@renderer/utils/open-file'
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'

const props = defineProps<{
  title: string
  rows: TaskDetailRow[]
  open: boolean
  folderPath?: string
}>()

const emit = defineEmits<{
  close: []
}>()

const onOpenChange = (open: boolean): void => {
  if (!open) emit('close')
}

const openFolder = async (): Promise<void> => {
  if (props.folderPath) await revealLocalPath(props.folderPath)
}
</script>
