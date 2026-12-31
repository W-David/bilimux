<template>
  <div
    class="inline-flex select-none items-center gap-0.5 rounded-lg border border-border bg-card p-0.5"
    role="radiogroup"
    :aria-label="ariaLabel">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      class="h-7 cursor-pointer rounded-[7px] px-3 text-xs font-medium transition-colors duration-150"
      :aria-checked="option.value === model"
      :class="option.value === model ? 'bg-white/8 text-foreground' : 'text-faint hover:text-subtle'"
      @click="onChange(option.value)">
      {{ option.label }}
    </button>
  </div>
</template>

<script setup lang="ts">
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
const ariaLabel = computed(() => props.ariaLabel)

const model = computed(() => (isLibraryCacheFilter(props.modelValue) ? props.modelValue : DEFAULT_LIBRARY_CACHE_FILTER))

const onChange = (value: LibraryCacheFilter): void => {
  if (value === model.value) return
  emit('update:modelValue', value)
}
</script>
