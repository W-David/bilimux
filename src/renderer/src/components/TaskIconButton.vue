<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    label: string
    icon: Component
    danger?: boolean
    disabled?: boolean
  }>(),
  {
    danger: false,
    disabled: false
  }
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()
</script>

<template>
  <Tooltip>
    <TooltipTrigger as-child>
      <button
        type="button"
        :aria-label="label"
        :disabled="disabled"
        class="flex size-8 cursor-pointer items-center justify-center rounded-lg transition-colors duration-150 hover:bg-white/6 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        :class="danger ? 'text-subtle hover:text-destructive' : 'text-subtle hover:text-foreground'"
        @click="emit('click', $event)">
        <component
          :is="icon"
          class="size-4" />
      </button>
    </TooltipTrigger>
    <TooltipContent
      side="top"
      :side-offset="6">
      {{ label }}
    </TooltipContent>
  </Tooltip>
</template>
