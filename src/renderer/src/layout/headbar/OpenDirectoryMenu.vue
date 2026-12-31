<script setup lang="ts">
import { ChevronDown as ChevronDownIcon, FolderOpen as FolderOpenIcon } from '@lucide/vue'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger
} from 'reka-ui'
import { usePreferenceStore } from '@renderer/store/preference'
import { openLocalPath } from '@renderer/utils/open-file'

const preferenceStore = usePreferenceStore()

const openDir = async (dir: string): Promise<void> => {
  await openLocalPath(dir, '找不到这个文件夹，可能已被删除或移动')
}

const openDownloadFolder = (): void => {
  void openDir(preferenceStore.preference['download-config'].outputDir)
}

const openConvertFolder = (): void => {
  void openDir(preferenceStore.preference['convert-config'].outputDir)
}
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <button
        type="button"
        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white/4 px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-white/8">
        <FolderOpenIcon class="size-3.5 text-subtle" />
        打开目录
        <ChevronDownIcon class="size-3.5 text-faint" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="6"
        class="data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 z-50 min-w-32 rounded-lg border border-border bg-popover p-1 shadow-xl outline-none">
        <DropdownMenuItem
          class="flex h-8 cursor-pointer items-center gap-2 rounded-[5px] px-2.5 text-[13px] text-foreground outline-none select-none data-[highlighted]:bg-white/6"
          @select="openDownloadFolder">
          <FolderOpenIcon class="size-3.5 text-faint" />
          下载目录
        </DropdownMenuItem>
        <DropdownMenuItem
          class="flex h-8 cursor-pointer items-center gap-2 rounded-[5px] px-2.5 text-[13px] text-foreground outline-none select-none data-[highlighted]:bg-white/6"
          @select="openConvertFolder">
          <FolderOpenIcon class="size-3.5 text-faint" />
          转换目录
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
