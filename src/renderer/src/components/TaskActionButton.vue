<script setup lang="ts">
import type { Component } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    icon: Component
    danger?: boolean
    disabled?: boolean
    showLabel?: boolean
  }>(),
  {
    danger: false,
    disabled: false,
    showLabel: false
  }
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

const handleClick = (event: MouseEvent): void => {
  if (props.disabled) return
  emit('click', event)
}
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    :aria-disabled="disabled ? 'true' : undefined"
    :tabindex="disabled ? -1 : undefined"
    class="inline-flex h-7 shrink-0 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    :class="[
      showLabel ? 'gap-1.5 px-2' : 'size-7',
      disabled ? 'cursor-not-allowed opacity-35' : 'cursor-pointer',
      danger ? 'text-destructive-soft' : 'text-faint',
      !disabled && danger ? 'hover:bg-destructive/10 hover:text-destructive' : '',
      !disabled && !danger ? 'hover:bg-white/6 hover:text-foreground' : ''
    ]"
    @click="handleClick">
    <component
      :is="icon"
      class="size-3.5 shrink-0" />
    <span
      v-if="showLabel"
      class="text-[11px] font-medium leading-none">
      {{ label }}
    </span>
  </button>
</template>
