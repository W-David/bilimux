<template>
  <div class="flex flex-col gap-2 rounded-sm px-3 py-4 transition-colors duration-150 hover:bg-white/4">
    <div class="flex items-center justify-start gap-2">
      <label class="text-[13px] font-medium text-subtle">{{ label }}</label>
      <slot name="label-extra" />
    </div>
    <InputGroup class="h-8 rounded-sm border-border bg-white/4 has-disabled:opacity-75">
      <InputGroupInput
        class="pointer-events-none cursor-default select-none px-3 font-mono text-xs text-foreground placeholder:text-faint"
        :model-value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        readonly
        tabindex="-1"
        aria-readonly="true" />
      <InputGroupButton
        size="icon-sm"
        class="mr-1 size-7 rounded-[4px] text-faint transition-colors duration-150 hover:bg-white/8 hover:text-foreground"
        :aria-label="action === 'reveal' ? '打开所在位置' : '选择目录'"
        @click="onButton">
        <FolderOpenIcon class="size-4" />
      </InputGroupButton>
    </InputGroup>
  </div>
</template>

<script setup lang="ts">
import { FolderOpen as FolderOpenIcon } from '@lucide/vue'
import { emitter } from '@renderer/ipc'
import { revealLocalPath } from '@renderer/utils/open-file'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue: string
    placeholder?: string
    disabled?: boolean
    /** directory：选目录写入 v-model；reveal：打开当前路径所在位置 */
    action?: 'directory' | 'reveal'
  }>(),
  {
    placeholder: '',
    disabled: false,
    action: 'directory'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const onButton = async (): Promise<void> => {
  if (props.action === 'reveal') {
    await revealLocalPath(props.modelValue, '找不到这个文件夹，可能已被删除或移动')
    return
  }

  const next = await emitter.invoke('open-file-dialog', {
    title: '选择目录',
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: props.modelValue,
    buttonLabel: '选择'
  })
  if (next) emit('update:modelValue', next)
}
</script>
