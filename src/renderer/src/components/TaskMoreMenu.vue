<script setup lang="ts">
import { MoreHorizontal as MoreHorizontalIcon } from '@lucide/vue'
import type { TaskMoreMenuItem } from '@renderer/components/taskMenu'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger
} from 'reka-ui'

defineProps<{
  items: TaskMoreMenuItem[]
}>()

const emit = defineEmits<{
  select: [key: string]
}>()
</script>

<template>
  <DropdownMenuRoot>
    <Tooltip>
      <TooltipTrigger as-child>
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            aria-label="更多操作"
            class="flex size-8 cursor-pointer items-center justify-center rounded-sm text-subtle transition-colors duration-150 hover:bg-white/6 hover:text-foreground">
            <MoreHorizontalIcon class="size-4" />
          </button>
        </DropdownMenuTrigger>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        :side-offset="6">
        更多操作
      </TooltipContent>
    </Tooltip>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="6"
        class="data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 z-50 min-w-36 rounded-lg border border-border bg-popover p-1 shadow-xl outline-none">
        <DropdownMenuItem
          v-for="item in items"
          :key="item.key"
          class="flex h-8 cursor-pointer items-center gap-2 rounded-[5px] px-2.5 text-[13px] outline-none select-none data-[highlighted]:bg-white/6"
          :class="item.danger ? 'text-destructive' : 'text-foreground'"
          @select="emit('select', item.key)">
          <component
            :is="item.icon"
            class="size-3.5 shrink-0"
            :class="item.danger ? 'text-destructive' : 'text-faint'" />
          {{ item.label }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
