<template>
  <div
    class="titlebar-end-pad draggable flex h-headbar shrink-0 items-stretch border-b border-border bg-background pl-2">
    <div
      v-if="tabs.length"
      class="flex h-full items-stretch">
      <HeadbarItem
        v-for="item in tabs"
        :key="String(item.name)"
        :to="String(item.name)" />
    </div>
    <div
      v-else-if="sectionLabel"
      class="flex h-full items-center pl-4 text-[15px] font-semibold text-foreground">
      {{ sectionLabel }}
    </div>
    <div
      v-if="isTasks"
      class="no-drag ml-auto flex h-full items-center gap-2">
      <OpenDirectoryMenu />
    </div>
  </div>
</template>

<script setup lang="ts">
import { getChildTabs, sectionRecord } from '@renderer/router/utils'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import HeadbarItem from './Item.vue'
import OpenDirectoryMenu from './OpenDirectoryMenu.vue'

const route = useRoute()

const section = computed(() => sectionRecord(route))
const tabs = computed(() => getChildTabs(section.value))
const sectionLabel = computed(() => section.value?.meta.menu?.label ?? '')
const isTasks = computed(() => section.value?.name === 'tasks')
</script>
