<template>
  <RouterLink
    v-slot="{ href, navigate, isActive }"
    :to="{ name: to }"
    custom>
    <a
      :href="href"
      :draggable="false"
      :data-tab-name="to"
      class="no-drag group relative flex h-full cursor-pointer items-center justify-center px-3.5 text-sm font-medium transition-colors duration-150 **:pointer-events-none"
      :class="isActive ? 'text-primary' : 'text-faint hover:text-subtle'"
      @mouseenter="preload"
      @focus="preload"
      @click="navigate">
      <span>{{ label }}</span>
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
const label = computed(() => target.value.meta.tab?.label ?? '')

const preload = (): void => {
  preloadRouteViews(props.to)
}
</script>
