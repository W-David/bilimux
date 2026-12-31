<template>
  <button
    type="button"
    class="group flex w-full min-w-0 flex-col gap-2 rounded-xl p-2 text-left transition-colors duration-150"
    :class="selected ? 'bg-white/5' : 'hover:bg-white/4'"
    :aria-pressed="selected"
    @click="emit('select', folder)">
    <!-- 收藏夹名称（左上）+ 分组标识 -->
    <div class="flex min-w-0 items-center gap-2">
      <span
        class="min-w-0 flex-1 truncate text-[13px] leading-4 transition-colors duration-150"
        :class="selected ? 'font-medium text-foreground' : 'text-subtle group-hover:text-foreground'">
        {{ folder.title }}
      </span>
      <span
        class="inline-flex shrink-0 items-center gap-1 text-[11px] leading-none"
        :class="groupClass">
        <component
          :is="groupIcon"
          class="size-3" />
        {{ groupLabel }}
      </span>
    </div>

    <!-- 收藏夹内实际视频封面：统一 96×60，同一行从左到右约 32% 宽度错位叠压 -->
    <div
      class="relative w-full"
      :style="{ height: `${COVER_HEIGHT}px` }">
      <template v-if="preview.covers.length">
        <div
          v-for="(cover, index) in preview.covers"
          :key="index"
          class="absolute top-0 left-0 overflow-hidden rounded-sm bg-muted shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
          :class="selected && index === preview.covers.length - 1 ? 'ring-2 ring-primary' : 'ring-1 ring-white/10'"
          :style="{
            width: `${COVER_WIDTH}px`,
            height: `${COVER_HEIGHT}px`,
            transform: `translateX(${index * STEP_X}px) rotate(${tiltOf(index)}deg)`,
            zIndex: index + 1
          }">
          <BiliImage
            :src="cover"
            preset="thumb"
            alt="" />
        </div>
      </template>
      <div
        v-else-if="loading"
        class="animate-pulse rounded-sm bg-white/8"
        :style="{ width: `${COVER_WIDTH}px`, height: `${COVER_HEIGHT}px` }" />
      <div
        v-else
        class="flex items-center justify-center rounded-sm bg-muted"
        :style="{ width: `${COVER_WIDTH}px`, height: `${COVER_HEIGHT}px` }">
        <FolderIcon class="size-5 text-faint" />
      </div>
    </div>

    <!-- 最上层（最新）视频名称 -->
    <div
      v-if="preview.videoTitle"
      class="truncate px-0.5 text-xs leading-4 text-faint">
      {{ preview.videoTitle }}
    </div>
  </button>
</template>

<script setup lang="ts">
import { Folder as FolderIcon, Globe as GlobeIcon, Lock as LockIcon, Star as StarIcon } from '@lucide/vue'
import BiliImage from '@renderer/components/BiliImage.vue'
import { useFolderPreview } from '@renderer/composables/useFolderPreview'
import { isDefaultFolder, isPrivateFolder } from '@renderer/utils/media'
import type { FavoriteFolder } from '@shared/types'
import { computed } from 'vue'

/** 统一封面尺寸 */
const COVER_WIDTH = 96
const COVER_HEIGHT = 60
/** 相邻封面按封面宽度的 32% 递增错位（略高于 30%） */
const STEP_RATIO = 0.32
const STEP_X = COVER_WIDTH * STEP_RATIO
/** 轻微的左右倾斜，略微不规则 */
const TILTS = [-3, 2.5, -1.5, 3.5]

const props = defineProps<{
  folder: FavoriteFolder
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', folder: FavoriteFolder): void
}>()

const { preview, loading } = useFolderPreview(() => props.folder)

const tiltOf = (index: number): number => TILTS[index % TILTS.length]

const isDefault = computed(() => isDefaultFolder(props.folder))
const isPrivate = computed(() => isPrivateFolder(props.folder))
const groupLabel = computed(() => (isDefault.value ? '默认' : isPrivate.value ? '私密' : '公开'))
const groupIcon = computed(() => (isDefault.value ? StarIcon : isPrivate.value ? LockIcon : GlobeIcon))
const groupClass = computed(() => (isDefault.value ? 'text-primary' : isPrivate.value ? 'text-subtle' : 'text-faint'))
</script>
