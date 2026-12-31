<template>
  <button
    type="button"
    class="group flex w-full min-w-0 flex-col gap-2 rounded-xl p-2 text-left transition-colors duration-150"
    :class="selected ? 'bg-white/5' : 'hover:bg-white/4'"
    :aria-pressed="selected"
    @click="emit('select', folder)">
    <!-- 标题：视频标题，独占卡片一行 -->
    <div
      class="h-4 w-full truncate text-[13px] leading-4 transition-colors duration-150"
      :class="selected ? 'font-medium text-foreground' : 'text-subtle group-hover:text-foreground'">
      {{ title }}
    </div>

    <!-- 收藏夹内实际视频封面：统一 96×60，同一行 5 张 25% 错位正好放下 -->
    <div
      class="relative w-full"
      :style="{ height: `${COVER_HEIGHT}px` }">
      <template v-if="preview.covers.length">
        <div
          v-for="(cover, index) in preview.covers"
          :key="index"
          class="absolute top-0 left-0 overflow-hidden rounded-sm border border-white/20 bg-muted shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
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

      <!-- 类型标签：右下角固定，置于最上层，偏黑蒙层背景，与外层同心圆角 -->
      <span
        class="absolute right-0 bottom-0 z-10 inline-flex h-5 shrink-0 items-center gap-1 rounded-sm bg-black/65 px-1.5 text-[11px] font-medium leading-none text-white/90 shadow-[0_2px_8px_rgba(0,0,0,0.35)] backdrop-blur-sm">
        <component
          :is="groupIcon"
          class="size-3" />
        {{ groupLabel }}
      </span>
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
/** 5 张封面正好放下：192px 内容宽 = 96 + 4 × 24 */
const STEP_X = 24
/** 轻微的左右倾斜，略微不规则 */
const TILTS = [-3, 2.5, -1.5, 3.5, -2.5]

const props = defineProps<{
  folder: FavoriteFolder
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'select', folder: FavoriteFolder): void
}>()

const { preview, loading } = useFolderPreview(() => props.folder)

/** 卡片标题 = 最上层（最新）视频的标题；无视频时回退收藏夹名称 */
const title = computed(() => preview.value.videoTitle || props.folder.title)

const tiltOf = (index: number): number => TILTS[index % TILTS.length]

const isDefault = computed(() => isDefaultFolder(props.folder))
const isPrivate = computed(() => isPrivateFolder(props.folder))
const groupLabel = computed(() => (isDefault.value ? '默认' : isPrivate.value ? '私密' : '公开'))
const groupIcon = computed(() => (isDefault.value ? StarIcon : isPrivate.value ? LockIcon : GlobeIcon))
</script>
