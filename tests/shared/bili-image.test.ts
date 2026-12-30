import { describe, expect, it } from 'vitest'
import {
  BILI_IMG_PROTOCOL,
  formatBiliImage,
  normalizeCoverUrl,
  toCachedRemoteImageUrl,
  toLocalImageUrl
} from '@shared/bili-image'

describe('normalizeCoverUrl', () => {
  it('handles empty, whitespace, protocol-relative, http and https URLs', () => {
    expect(normalizeCoverUrl()).toBe('')
    expect(normalizeCoverUrl('   ')).toBe('')
    expect(normalizeCoverUrl('//i1.hdslb.com/bfs/archive/abc.jpg')).toBe('https://i1.hdslb.com/bfs/archive/abc.jpg')
    expect(normalizeCoverUrl('http://i2.hdslb.com/bfs/archive/abc.jpg')).toBe(
      'https://i2.hdslb.com/bfs/archive/abc.jpg'
    )
    expect(normalizeCoverUrl('  https://i0.hdslb.com/bfs/archive/abc.jpg  ')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg'
    )
  })
})

describe('formatBiliImage', () => {
  const sample = 'https://i1.hdslb.com/bfs/archive/abc.jpg'

  it('formats every preset width to WebP and returns normalized raw unchanged', () => {
    expect(formatBiliImage(sample, 'raw')).toBe('https://i1.hdslb.com/bfs/archive/abc.jpg')
    expect(formatBiliImage(sample, 'avatar')).toBe('https://i0.hdslb.com/bfs/archive/abc.jpg@160w.webp')
    expect(formatBiliImage(sample, 'thumb')).toBe('https://i0.hdslb.com/bfs/archive/abc.jpg@280w.webp')
    expect(formatBiliImage(sample, 'card')).toBe('https://i0.hdslb.com/bfs/archive/abc.jpg@672w.webp')
    expect(formatBiliImage(sample, 'poster')).toBe('https://i0.hdslb.com/bfs/archive/abc.jpg@400w.webp')
    expect(formatBiliImage(sample, 'preview')).toBe('https://i0.hdslb.com/bfs/archive/abc.jpg@960w.webp')
  })

  it('normalizes iN.hdslb.com shards to i0 while leaving non-shard and non-/bfs/ paths untouched', () => {
    expect(formatBiliImage('http://i2.hdslb.com/bfs/face/u.png', 'avatar')).toBe(
      'https://i0.hdslb.com/bfs/face/u.png@160w.webp'
    )
    expect(formatBiliImage('https://s1.hdslb.com/bfs/static/logo.png', 'card')).toBe(
      'https://s1.hdslb.com/bfs/static/logo.png@672w.webp'
    )
    expect(formatBiliImage('https://i1.hdslb.com/other/abc.jpg', 'card')).toBe('https://i1.hdslb.com/other/abc.jpg')
    expect(formatBiliImage('https://s1.hdslb.com/static/abc.png', 'card')).toBe('https://s1.hdslb.com/static/abc.png')
  })

  it('preserves biliimg.com hostname and adds resize suffix for /bfs/ raster images', () => {
    expect(formatBiliImage('https://archive.biliimg.com/bfs/archive/x.jpeg', 'card')).toBe(
      'https://archive.biliimg.com/bfs/archive/x.jpeg@672w.webp'
    )
  })

  it('replaces existing BFS @ suffix without duplicating @', () => {
    expect(formatBiliImage('https://i1.hdslb.com/bfs/archive/abc.jpg@100w', 'card')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg@672w.webp'
    )
    expect(formatBiliImage('https://i0.hdslb.com/bfs/archive/abc.jpg@672w_378h_1c.webp', 'preview')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg@960w.webp'
    )
  })

  it('leaves gif, svg, signed query URLs, external hosts, and invalid URLs untouched', () => {
    expect(formatBiliImage('https://i0.hdslb.com/bfs/archive/anim.gif', 'card')).toBe(
      'https://i0.hdslb.com/bfs/archive/anim.gif'
    )
    expect(formatBiliImage('https://i0.hdslb.com/bfs/archive/icon.svg', 'card')).toBe(
      'https://i0.hdslb.com/bfs/archive/icon.svg'
    )
    expect(formatBiliImage('https://i1.hdslb.com/bfs/archive/abc.jpg?token=abc', 'card')).toBe(
      'https://i0.hdslb.com/bfs/archive/abc.jpg?token=abc'
    )
    expect(formatBiliImage('https://example.com/bfs/archive/abc.jpg', 'card')).toBe(
      'https://example.com/bfs/archive/abc.jpg'
    )
    expect(formatBiliImage('not-a-valid-url', 'card')).toBe('not-a-valid-url')
  })
})

describe('toCachedRemoteImageUrl', () => {
  it('wraps Bilibili CDN image URLs into bilimux-img://remote with preset formatting', () => {
    const formatted = 'https://i0.hdslb.com/bfs/archive/abc.jpg@672w.webp'
    expect(toCachedRemoteImageUrl('http://i1.hdslb.com/bfs/archive/abc.jpg', 'card')).toBe(
      `${BILI_IMG_PROTOCOL}://remote?u=${encodeURIComponent(formatted)}`
    )
    const raw = 'https://i2.hdslb.com/bfs/archive/abc.jpg'
    expect(toCachedRemoteImageUrl(raw, 'raw')).toBe(`${BILI_IMG_PROTOCOL}://remote?u=${encodeURIComponent(raw)}`)
  })

  it('passes through empty, non-Bilibili, and invalid URLs untouched', () => {
    expect(toCachedRemoteImageUrl('')).toBe('')
    expect(toCachedRemoteImageUrl('https://example.com/a.jpg', 'card')).toBe('https://example.com/a.jpg')
    expect(toCachedRemoteImageUrl('not-a-url', 'card')).toBe('not-a-url')
  })
})

describe('toLocalImageUrl', () => {
  it('encodes local paths and returns empty string for blank inputs', () => {
    expect(toLocalImageUrl()).toBe('')
    expect(toLocalImageUrl('   ')).toBe('')
    expect(toLocalImageUrl('/Users/a/缓存 目录/group.jpg')).toBe(
      `${BILI_IMG_PROTOCOL}://local?p=${encodeURIComponent('/Users/a/缓存 目录/group.jpg')}`
    )
  })
})
