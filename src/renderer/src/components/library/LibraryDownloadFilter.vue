<template>
  <div
    class="flex select-none items-center"
    role="group"
    :aria-label="ariaLabel">
    <button
      v-for="(option, index) in options"
      :key="option.value"
      type="button"
      class="inline-flex h-8 cursor-pointer items-center gap-1.5 text-[13px] font-medium transition-colors duration-150"
      :class="[option.value === model ? 'text-primary' : 'text-faint hover:text-subtle', index > 0 ? 'ml-5' : '']"
      :aria-pressed="option.value === model"
      @click="onChange(option.value)">
      <component
        :is="icons[option.value]"
        class="size-3.5 shrink-0"
        aria-hidden="true" />
      {{ option.label }}
      <span
        class="text-xs font-normal tabular-nums"
        :class="option.value === model ? 'text-primary/80' : 'text-faint'">
        {{ counts[option.value] ?? 0 }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { CircleCheck as CircleCheckIcon, Hourglass as HourglassIcon, LayoutGrid as LayoutGridIcon } from '@lucide/vue'
import {
  DEFAULT_LIBRARY_CACHE_FILTER,
  isLibraryCacheFilter,
  LIBRARY_CACHE_FILTERS,
  type LibraryCacheFilter
} from '@shared/library-filter'
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: LibraryCacheFilter
    counts: Record<LibraryCacheFilter, number>
    ariaLabel?: string
  }>(),
  {
    ariaLabel: '按转换状态筛选'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: LibraryCacheFilter]
}>()

const options = LIBRARY_CACHE_FILTERS
const icons = {
  all: LayoutGridIcon,
  downloaded: CircleCheckIcon,
  undownloaded: HourglassIcon
}
const ariaLabel = computed(() => props.ariaLabel)

const model = computed(() => (isLibraryCacheFilter(props.modelValue) ? props.modelValue : DEFAULT_LIBRARY_CACHE_FILTER))

const onChange = (value: LibraryCacheFilter): void => {
  if (value === model.value) return
  emit('update:modelValue', value)
}
</script>
