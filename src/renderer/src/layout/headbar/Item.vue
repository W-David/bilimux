<template>
  <RouterLink
    v-slot="{ href, navigate, isActive }"
    :to="{ name: to }"
    custom>
    <a
      :href="href"
      :draggable="false"
      class="no-drag relative flex h-full cursor-pointer items-center justify-center gap-2 px-5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-400/60 **:pointer-events-none"
      :class="isActive ? 'text-pink-400' : 'text-zinc-400 hover:text-gray-200'"
      @mouseenter="preload"
      @focus="preload"
      @click="navigate">
      <component
        :is="icon"
        v-if="icon"
        class="size-4" />
      <span>{{ label }}</span>
      <span
        v-if="badgeText"
        class="rounded-full bg-pink-500/20 px-1.5 py-0.5 text-2xs font-medium text-pink-300 tabular-nums">
        {{ badgeText }}
      </span>
      <span
        v-if="isActive"
        class="absolute inset-x-0 bottom-0 h-0.5 bg-pink-400" />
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
const label = computed(() => target.value.meta.tab?.label ?? '')
const icon = computed(() => target.value.meta.tab?.icon)
const badgeText = computed(() => (props.badge > 99 ? '99+' : props.badge > 0 ? String(props.badge) : ''))

const preload = (): void => {
  preloadRouteViews(props.to)
}
</script>
