import { describe, expect, it } from 'vitest'
import { assertAllowedHttpUrl, assertAllowedImageUrl } from '@main/utils/allowed-url'

describe('assertAllowedHttpUrl', () => {
  it('allows HTTPS requests to bilibili.com and bilivideo.com domains and subdomains', () => {
    expect(assertAllowedHttpUrl('https://bilibili.com/video/BV1xx411c7mD').hostname).toBe('bilibili.com')
    expect(assertAllowedHttpUrl('https://api.bilibili.com/x/web-interface/nav').hostname).toBe('api.bilibili.com')
    expect(assertAllowedHttpUrl('https://upos-sz-mirrorcos.bilivideo.com/upgcxcode/1.m4s').hostname).toBe(
      'upos-sz-mirrorcos.bilivideo.com'
    )
    expect(assertAllowedHttpUrl('https://API.BILIBILI.COM/x/player/pagelist').hostname).toBe('api.bilibili.com')
  })

  it('rejects non-HTTPS protocols and malformed URLs', () => {
    expect(() => assertAllowedHttpUrl('http://api.bilibili.com/x/web-interface/nav')).toThrow('只允许 HTTPS 请求')
    expect(() => assertAllowedHttpUrl('file:///etc/passwd')).toThrow('只允许 HTTPS 请求')
    expect(() => assertAllowedHttpUrl('javascript:alert(1)')).toThrow('只允许 HTTPS 请求')
    expect(() => assertAllowedHttpUrl('not-a-url')).toThrow('无效的请求地址')
  })

  it('rejects spoofed hostnames and unrelated domains', () => {
    expect(() => assertAllowedHttpUrl('https://evilbilibili.com/api')).toThrow('不允许的请求地址')
    expect(() => assertAllowedHttpUrl('https://bilibili.com.evil.com/api')).toThrow('不允许的请求地址')
    expect(() => assertAllowedHttpUrl('https://notbilivideo.com/v.m4s')).toThrow('不允许的请求地址')
    expect(() => assertAllowedHttpUrl('https://example.com/')).toThrow('不允许的请求地址')
  })
})

describe('assertAllowedImageUrl', () => {
  it('allows HTTPS image URLs on hdslb.com, biliimg.com, and bilibili.com', () => {
    expect(assertAllowedImageUrl('https://i0.hdslb.com/bfs/archive/abc.jpg@672w.webp').hostname).toBe('i0.hdslb.com')
    expect(assertAllowedImageUrl('https://archive.biliimg.com/bfs/archive/abc.jpg').hostname).toBe(
      'archive.biliimg.com'
    )
    expect(assertAllowedImageUrl('https://www.bilibili.com/favicon.ico').hostname).toBe('www.bilibili.com')
  })

  it('rejects non-HTTPS protocols, malformed URLs, and disallowed image hosts', () => {
    expect(() => assertAllowedImageUrl('not-a-url')).toThrow('无效的图片地址')
    expect(() => assertAllowedImageUrl('http://i0.hdslb.com/bfs/archive/abc.jpg')).toThrow('只允许 HTTPS 图片请求')
    expect(() => assertAllowedImageUrl('https://evilhdslb.com/a.jpg')).toThrow('不允许的图片地址')
    expect(() => assertAllowedImageUrl('https://example.com/a.jpg')).toThrow('不允许的图片地址')
  })
})
