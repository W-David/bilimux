import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { getMixinKey, signWbiParams } from '@main/utils/wbi'

const IMG_KEY = '7cd084941338484aae1ad9425b84077c'
const SUB_KEY = '4932caff0ff746eab6f01bf08b70ac45'
const MIXIN_KEY = 'ea1db124af3c7062474693fa704f4ff8'

describe('getMixinKey', () => {
  it('matches the official bilibili-API-collect test vector and truncates to 32 chars', () => {
    const mixin = getMixinKey(IMG_KEY, SUB_KEY)
    expect(mixin).toBe(MIXIN_KEY)
    expect(mixin).toHaveLength(32)
  })
})

describe('signWbiParams', () => {
  it('matches the official bilibili-API-collect w_rid vector', () => {
    const signed = signWbiParams(
      { foo: '114', bar: '514', zab: 1919810 },
      { imgKey: IMG_KEY, subKey: SUB_KEY },
      1702204169
    )
    expect(signed).toEqual({
      foo: '114',
      bar: '514',
      zab: '1919810',
      wts: '1702204169',
      w_rid: '8f6f2b5b3d485fe1886cec6a0be8c5d4'
    })
  })

  it("strips [!'()*] characters, encodes spaces as %20 and CJK as uppercase hex, and drops empty values", () => {
    const wts = 1702204169
    const signed = signWbiParams(
      {
        foo: "one! two' (three)*",
        bar: '五一四',
        empty: '',
        undef: undefined,
        nullVal: null as unknown as undefined
      },
      { imgKey: IMG_KEY, subKey: SUB_KEY },
      wts
    )

    expect(signed.foo).toBe('one two three')
    expect(signed.bar).toBe('五一四')
    expect('empty' in signed).toBe(false)
    expect('undef' in signed).toBe(false)
    expect('nullVal' in signed).toBe(false)

    const expectedQuery = `bar=%E4%BA%94%E4%B8%80%E5%9B%9B&foo=one%20two%20three&wts=${wts}`
    const expectedRid = createHash('md5')
      .update(expectedQuery + MIXIN_KEY)
      .digest('hex')
    expect(signed.w_rid).toBe(expectedRid)
  })
})
