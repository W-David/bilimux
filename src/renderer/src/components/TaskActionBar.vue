<template>
  <div
    class="flex h-8 w-[8.5rem] shrink-0 items-center gap-2 overflow-hidden rounded-full bg-white/4"
    :class="padded ? 'px-2' : 'p-0'">
    <slot />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    padded?: boolean
  }>(),
  {
    padded: true
  }
)
</script>
