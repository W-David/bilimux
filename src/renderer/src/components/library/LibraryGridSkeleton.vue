<template>
  <div :class="gridClass">
    <div
      v-for="i in count"
      :key="i"
      class="flex flex-col gap-2 rounded-xl p-2">
      <Skeleton
        v-if="isPoster"
        class="aspect-2/3 w-full rounded-sm" />
      <Skeleton
        v-else
        class="aspect-video w-full rounded-sm" />
      <div class="flex flex-col gap-2 px-0.5">
        <Skeleton class="h-4 w-4/5 rounded-sm" />
        <Skeleton class="h-3 w-2/5 rounded-sm" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    count?: number
    poster?: boolean
    variant?: 'poster' | 'video' | 'cache'
  }>(),
  {
    count: 8,
    poster: false
  }
)

const isPoster = computed(() => props.variant === 'poster' || props.poster)

const gridClass = computed(() => {
  if (isPoster.value) return 'library-poster-grid'
  return props.variant === 'cache' ? 'cache-video-grid' : 'library-video-grid'
})
</script>
