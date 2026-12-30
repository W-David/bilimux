import { describe, expect, it } from 'vitest'
import { assertAllowedHttpUrl } from './allowed-url'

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
