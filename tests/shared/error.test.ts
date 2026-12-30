import { describe, expect, it } from 'vitest'
import { toErrorMessage } from '@shared/error'

describe('toErrorMessage', () => {
  it('返回 Error 的 message', () => {
    expect(toErrorMessage(new Error('网络错误'))).toBe('网络错误')
  })

  it('非 Error 值按字符串返回', () => {
    expect(toErrorMessage('字符串错误')).toBe('字符串错误')
    expect(toErrorMessage(null)).toBe('null')
    expect(toErrorMessage(undefined)).toBe('undefined')
  })
})
