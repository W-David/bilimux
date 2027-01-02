<template>
  <RouterLink
    v-slot="{ href, navigate, isActive }"
    :to="{ name: to }"
    custom>
    <Tooltip>
      <TooltipTrigger as-child>
        <a
          :href="href"
          :draggable="false"
          :aria-label="label"
          :aria-current="isActive ? 'page' : undefined"
          :data-menu-name="to"
          class="no-drag group flex size-11 cursor-pointer select-none items-center justify-center rounded-xl transition-colors duration-150 **:pointer-events-none"
          :class="isActive ? 'bg-primary/12 text-primary' : 'text-faint hover:bg-primary/6 hover:text-subtle'"
          @mouseenter="preload"
          @focus="preload"
          @click="navigate">
          <component
            :is="icon"
            class="size-[22px]" />
        </a>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          side="right"
          :side-offset="26"
          class="pointer-events-none z-50 select-none rounded-lg border border-white/12 bg-popover px-3 py-1.5 text-popover-foreground shadow-[0_12px_28px_-10px_rgba(0,0,0,0.75)] data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:slide-in-from-left-1 data-[state=instant-open]:animate-in data-[state=instant-open]:fade-in-0 data-[state=instant-open]:slide-in-from-left-1 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-left-1 duration-150">
          <div class="text-xs font-medium leading-tight text-popover-foreground">{{ label }}</div>
          <div
            v-if="description && description !== label"
            class="mt-0.5 text-[11px] leading-tight text-subtle">
            {{ description }}
          </div>
        </TooltipContent>
      </TooltipPortal>
    </Tooltip>
  </RouterLink>
</template>

<script setup lang="ts">
import { Tooltip, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { preloadRouteViews } from '@renderer/router/views'
import { TooltipContent, TooltipPortal } from 'reka-ui'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{
  to: string
}>()

const router = useRouter()

const target = computed(() => router.resolve({ name: props.to }))
const label = computed(() => target.value.meta.menu?.label ?? '')
const description = computed(() => target.value.meta.menu?.description ?? '')
const icon = computed(() => target.value.meta.menu?.icon)

const preload = (): void => {
  preloadRouteViews(props.to)
}
</script>
