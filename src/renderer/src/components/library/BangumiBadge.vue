<template>
  <span class="inline-flex">
    <span
      v-if="kind === 'official'"
      class="inline-flex h-[18px] items-center rounded-l-full bg-[#0B91BE] px-1.5 text-[10px] font-semibold leading-none text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
      {{ badge }}
    </span>
    <span
      v-else-if="kind === 'vip' && badge === '大会员'"
      class="inline-flex h-[18px] items-center gap-1 rounded-l-full bg-[#D44E7D] pl-0.5 pr-1.5 text-[10px] font-semibold leading-none text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
      <span
        class="flex size-3.5 shrink-0 items-center justify-center rounded-full border border-white/70 text-[9px] font-semibold leading-none">
        大
      </span>
      <span class="leading-none">会员</span>
    </span>
    <span
      v-else-if="kind === 'vip'"
      class="inline-flex h-[18px] items-center rounded-l-full bg-[#D44E7D] px-1.5 text-[10px] font-semibold leading-none text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
      {{ badge }}
    </span>
    <span
      v-else
      class="inline-flex h-[18px] items-center rounded-l-full bg-black/65 px-1.5 text-[10px] font-medium leading-none text-white/90">
      {{ badge }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  badge: string
}>()

const kind = computed<'official' | 'vip' | 'neutral'>(() => {
  const badge = props.badge.trim()
  if (badge === '出品' || badge === '独家') return 'official'
  if (badge.includes('会员') || badge.includes('特价')) return 'vip'
  return 'neutral'
})
</script>
