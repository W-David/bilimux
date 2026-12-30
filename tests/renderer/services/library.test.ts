import { describe, expect, it } from 'vitest'
import { sortFavoriteFolders } from '@renderer/services/library'
import { isDefaultFolder } from '@renderer/utils/media'
import type { FavoriteFolder } from '@shared/types'

function folder(id: number, attr: number): FavoriteFolder {
  return { id, mid: 1, attr, title: `folder-${id}`, media_count: 0 }
}

describe('默认收藏夹', () => {
  it('根据 attr 第 1 位识别默认收藏夹', () => {
    expect(isDefaultFolder(folder(1, 0))).toBe(true)
    expect(isDefaultFolder(folder(2, 1))).toBe(true)
    expect(isDefaultFolder(folder(3, 2))).toBe(false)
    expect(isDefaultFolder(folder(4, 22))).toBe(false)
  })

  it('把默认收藏夹移到最前并保持其余顺序', () => {
    const sorted = sortFavoriteFolders([folder(1, 22), folder(2, 23), folder(3, 0), folder(4, 22)])
    expect(sorted.map(item => item.id)).toEqual([3, 1, 2, 4])
  })
})
