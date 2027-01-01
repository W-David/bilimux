<template>
  <div class="flex w-full flex-col gap-6">
    <div class="divide-y divide-border rounded-xl border border-border bg-card p-2">
      <div
        class="flex h-13 items-center justify-between gap-4 rounded-sm px-3 transition-colors duration-150 hover:bg-white/4">
        <label
          for="preference-ignore-invalid-videos"
          class="text-sm text-foreground">
          忽略已失效的视频
        </label>
        <Switch
          id="preference-ignore-invalid-videos"
          v-model="preference['ignore-invalid-videos']" />
      </div>
      <div
        class="flex h-13 items-center justify-between gap-4 rounded-sm px-3 transition-colors duration-150 hover:bg-white/4">
        <label
          for="preference-auto-select-episodes"
          class="text-sm text-foreground">
          自动全选视频分集
        </label>
        <Switch
          id="preference-auto-select-episodes"
          v-model="preference['auto-select-episodes']" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { usePreferenceStore } from '@renderer/store/preference'
import { storeToRefs } from 'pinia'

const store = usePreferenceStore()
const { preference } = storeToRefs(store)
</script>
