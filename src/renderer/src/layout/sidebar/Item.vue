<template>
  <RouterLink
    v-slot="{ href, navigate, isActive }"
    :to="{ name: to }"
    custom>
    <a
      :href="href"
      :draggable="false"
      :title="label"
      :aria-label="label"
      :data-menu-name="to"
      class="no-drag group w-full min-w-0 cursor-pointer rounded-lg px-1 py-2 flex select-none flex-col items-center gap-1.5 transition-colors duration-150 **:pointer-events-none"
      :class="isActive ? 'bg-primary/12 text-primary' : 'text-faint hover:bg-primary/6 hover:text-subtle'"
      @mouseenter="preload"
      @focus="preload"
      @click="navigate">
      <component
        :is="icon"
        class="size-5" />
      <span class="block w-full min-w-0 truncate text-center text-xs leading-none">{{ label }}</span>
    </a>
  </RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { preloadRouteViews } from '@renderer/router/views'

const props = defineProps<{
  to: string
}>()

const router = useRouter()

const target = computed(() => router.resolve({ name: props.to }))
const label = computed(() => target.value.meta.menu?.label ?? '')
const icon = computed(() => target.value.meta.menu?.icon)

const preload = (): void => {
  preloadRouteViews(props.to)
}
</script>
