<template>
  <span
    v-if="src"
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/8"
    :class="sizeClass">
    <BiliImage
      :src="src"
      preset="avatar"
      :alt="alt">
      <template #fallback>
        <span class="block h-full w-full" />
      </template>
    </BiliImage>
  </span>
</template>

<script setup lang="ts">
import BiliImage from '@renderer/components/BiliImage.vue'
import { computed } from 'vue'

type AvatarSize = 'xs' | 'sm' | 'md'

const props = withDefaults(
  defineProps<{
    src?: string
    alt?: string
    size?: AvatarSize
  }>(),
  {
    src: '',
    alt: '',
    size: 'sm'
  }
)

const sizeClass = computed(() => {
  if (props.size === 'xs') return 'size-3.5'
  if (props.size === 'md') return 'size-5'
  return 'size-4'
})
</script>
