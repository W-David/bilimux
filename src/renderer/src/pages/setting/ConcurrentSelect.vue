<template>
  <div
    class="flex h-13 items-center justify-between gap-4 rounded-sm px-3 transition-colors duration-150 hover:bg-white/4">
    <label class="text-sm text-foreground">{{ label }}</label>
    <Select
      :model-value="String(modelValue)"
      @update:model-value="onChange">
      <SelectTrigger class="h-8 w-44 rounded-sm text-xs">
        <SelectValue :placeholder="placeholder" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem
            v-for="option in props.options"
            :key="option"
            :value="String(option)">
            {{ option }}
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  </div>
</template>

<script setup lang="ts">
import { clampConcurrent, CONCURRENT_OPTIONS } from '@shared/concurrent'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue: number
    placeholder?: string
    options?: readonly number[]
    clampValue?: (value: unknown) => number
  }>(),
  {
    placeholder: '选择并行任务数',
    options: () => CONCURRENT_OPTIONS,
    clampValue: clampConcurrent
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const onChange = (value: string | number): void => {
  emit('update:modelValue', props.clampValue(value))
}
</script>
