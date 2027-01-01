import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  buildVideoIdentity,
  isSameVideoIdentity,
  parseVideoIdentity,
  readVideoIdentityFromMp4,
  serializeVideoIdentity
} from '@main/core/VideoIdentity'

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length, 0)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, payload])
}

function mp4WithIdentity(payload?: string): Buffer {
  const ftyp = box('ftyp', Buffer.from('isom'))
  const udta = payload === undefined ? Buffer.alloc(0) : box('udta', box('BLMX', Buffer.from(payload, 'utf8')))
  const moov = box('moov', payload === undefined ? Buffer.alloc(0) : udta)
  return Buffer.concat([ftyp, moov])
}

const tempDirs: string[] = []

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => fs.rm(dir, { recursive: true, force: true })))
})

describe('VideoIdentity', () => {
  it('builds and normalizes identity fields', () => {
    const identity = buildVideoIdentity({
      bvid: ' BV1abc ',
      cid: 123,
      qn: 116.9,
      codec: 12,
      kind: 'ogv',
      epId: 99
    })
    expect(identity).toEqual({
      v: 1,
      bvid: 'BV1abc',
      cid: 123,
      qn: 116,
      codec: 'hevc',
      kind: 'ogv',
      epId: 99
    })
    expect(buildVideoIdentity({ bvid: '', cid: 1 })).toBeNull()
    expect(buildVideoIdentity({ bvid: 'BV1', cid: 0 })).toBeNull()
    expect(buildVideoIdentity({ bvid: 'BV1', cid: 1, codec: 'vp9' })).toEqual({ v: 1, bvid: 'BV1', cid: 1 })
  })

  it('round-trips serialized identity and rejects invalid payloads', () => {
    const identity = buildVideoIdentity({ bvid: 'BV1round', cid: 77, qn: 80, codec: 'avc', kind: 'ugc' })
    expect(identity).not.toBeNull()
    expect(parseVideoIdentity(serializeVideoIdentity(identity!))).toEqual(identity)
    expect(parseVideoIdentity('not-json')).toBeNull()
    expect(parseVideoIdentity('{"v":2,"bvid":"BV1","cid":1}')).toBeNull()
  })

  it('matches bvid+cid and only compares fields known to the current task', () => {
    const identity = buildVideoIdentity({ bvid: 'BV1match', cid: 10, qn: 80, codec: 'avc', kind: 'ugc' })!
    expect(isSameVideoIdentity(identity, identity)).toBe(true)
    expect(isSameVideoIdentity({ ...identity, bvid: 'BV1other' }, identity)).toBe(false)
    expect(isSameVideoIdentity({ ...identity, cid: 11 }, identity)).toBe(false)
    expect(isSameVideoIdentity({ ...identity, qn: undefined }, identity)).toBe(false)
    expect(isSameVideoIdentity({ ...identity, codec: undefined }, identity)).toBe(false)
    expect(isSameVideoIdentity({ ...identity, kind: undefined }, identity)).toBe(false)

    const minimalExpected = buildVideoIdentity({ bvid: 'BV1match', cid: 10 })!
    expect(isSameVideoIdentity(identity, minimalExpected)).toBe(true)
    expect(isSameVideoIdentity(null, minimalExpected)).toBe(false)

    const withEpId = buildVideoIdentity({ bvid: 'BV1match', cid: 10, kind: 'ogv', epId: 55 })!
    expect(isSameVideoIdentity(identity, withEpId)).toBe(false)
    expect(isSameVideoIdentity({ ...identity, kind: 'ogv', epId: 55 }, withEpId)).toBe(true)
  })

  it('reads identity from moov/udta/BLMX and treats legacy files as unknown', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bilimux-identity-'))
    tempDirs.push(dir)
    const valid = buildVideoIdentity({ bvid: 'BV1box', cid: 20, qn: 80, codec: 'avc', kind: 'ugc' })!

    const goodFile = path.join(dir, 'good.mp4')
    await fs.writeFile(goodFile, mp4WithIdentity(serializeVideoIdentity(valid)))
    expect(await readVideoIdentityFromMp4(goodFile)).toEqual(valid)

    const legacyFile = path.join(dir, 'legacy.mp4')
    await fs.writeFile(legacyFile, mp4WithIdentity())
    expect(await readVideoIdentityFromMp4(legacyFile)).toBeNull()

    const corruptFile = path.join(dir, 'corrupt.mp4')
    await fs.writeFile(corruptFile, mp4WithIdentity('{oops'))
    expect(await readVideoIdentityFromMp4(corruptFile)).toBeNull()

    expect(await readVideoIdentityFromMp4(path.join(dir, 'missing.mp4'))).toBeNull()
  })
})
