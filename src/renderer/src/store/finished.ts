import type { FinishedSortBy, FinishedSortDir } from '@shared/finished'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export type FinishedEpisodeView = 'list' | 'grid'

/**
 * 成片页共享 UI 状态（供顶栏搜索框与成片视图同步）
 */
export const useFinishedStore = defineStore('finished', () => {
  const searchQuery = ref('')
  const sortBy = ref<FinishedSortBy>('recent')
  const sortDir = ref<FinishedSortDir>('desc')
  const episodeView = ref<FinishedEpisodeView>('list')

  const setSortBy = (next: FinishedSortBy): void => {
    sortBy.value = next
  }

  const toggleSortDir = (): void => {
    sortDir.value = sortDir.value === 'desc' ? 'asc' : 'desc'
  }

  const clearSearch = (): void => {
    searchQuery.value = ''
  }

  return {
    searchQuery,
    sortBy,
    sortDir,
    episodeView,
    setSortBy,
    toggleSortDir,
    clearSearch
  }
})
