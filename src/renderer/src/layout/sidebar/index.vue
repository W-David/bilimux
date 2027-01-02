<template>
  <div class="h-full min-w-0 overflow-x-hidden border-r border-border bg-sidebar">
    <div class="h-full min-w-0 flex flex-col items-center px-2 pt-(--headbar-height) pb-4">
      <div class="flex w-full min-w-0 flex-col items-center gap-1">
        <SidebarItem
          v-for="item in primaryMenus"
          :key="String(item.name)"
          :to="String(item.name)" />
      </div>
      <div class="flex-1"></div>
      <div class="flex w-full min-w-0 flex-col items-center gap-1">
        <SidebarItem
          v-if="secondaryMenu"
          :to="String(secondaryMenu.name)" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { getChildMenus } from '@renderer/router/utils'
import { useRouter } from 'vue-router'
import SidebarItem from './Item.vue'

const router = useRouter()
const main = router.getRoutes().find(record => record.name === 'main')
const menus = getChildMenus(main)

const primaryMenus = menus.filter(item => String(item.name) !== 'prefer')
const secondaryMenu = menus.find(item => String(item.name) === 'prefer')
</script>

<style lang="css" scoped></style>
