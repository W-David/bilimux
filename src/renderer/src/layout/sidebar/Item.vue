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
      class="no-drag w-full min-w-0 cursor-pointer rounded-xl px-1 py-2.5 flex select-none flex-col items-center gap-1 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/60 **:pointer-events-none"
      :class="isActive ? 'bg-pink-400/10 text-pink-400' : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'"
      @mouseenter="preload"
      @focus="preload"
      @click="navigate">
      <span class="relative flex items-center justify-center">
        <component
          :is="icon"
          class="size-5" />
        <span
          v-if="badgeText"
          class="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-pink-500 px-1 text-3xs font-semibold text-white tabular-nums">
          {{ badgeText }}
        </span>
      </span>
      <span class="block w-full min-w-0 truncate text-center text-caption leading-none">{{ label }}</span>
    </a>
  </RouterLink>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { preloadRouteViews } from '@renderer/router/views'

const props = withDefaults(
  defineProps<{
    to: string
    badge?: number
  }>(),
  {
    badge: 0
  }
)

const router = useRouter()

const target = computed(() => router.resolve({ name: props.to }))
const label = computed(() => target.value.meta.menu?.label ?? '')
const icon = computed(() => target.value.meta.menu?.icon)
const badgeText = computed(() => (props.badge > 99 ? '99+' : props.badge > 0 ? String(props.badge) : ''))

const preload = (): void => {
  preloadRouteViews(props.to)
}
</script>
