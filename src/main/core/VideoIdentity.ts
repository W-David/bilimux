import { codecNameFromId, type DownloadCodecPref } from '@shared/download'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'

export const VIDEO_IDENTITY_BOX_TYPE = 'BLMX'
export const VIDEO_IDENTITY_VERSION = 1

export type VideoIdentityInput = {
  bvid?: string
  cid?: number
  qn?: number
  codec?: DownloadCodecPref | string
  kind?: string
  epId?: number
}

export type VideoIdentity = {
  v: number
  bvid: string
  cid: number
  qn?: number
  codec?: string
  kind?: string
  epId?: number
}

export function buildVideoIdentity(input: VideoIdentityInput): VideoIdentity | null {
  const bvid = input.bvid?.trim() ?? ''
  const cid = Number(input.cid)
  if (!bvid || !Number.isFinite(cid) || cid <= 0) return null

  const identity: VideoIdentity = { v: VIDEO_IDENTITY_VERSION, bvid, cid }
  const qn = Number(input.qn)
  if (Number.isFinite(qn) && qn > 0) identity.qn = Math.trunc(qn)
  const codec = codecNameFromId(input.codec)
  if (codec) identity.codec = codec
  const kind = input.kind?.trim()
  if (kind === 'ugc' || kind === 'ogv') identity.kind = kind
  const epId = Number(input.epId)
  if (Number.isFinite(epId) && epId > 0) identity.epId = Math.trunc(epId)
  return identity
}

export function serializeVideoIdentity(identity: VideoIdentity): string {
  return JSON.stringify(identity)
}

export function parseVideoIdentity(raw: string): VideoIdentity | null {
  try {
    const data = JSON.parse(raw) as Partial<VideoIdentity>
    if (!data || typeof data !== 'object' || data.v !== VIDEO_IDENTITY_VERSION) return null
    return buildVideoIdentity({
      bvid: data.bvid,
      cid: data.cid,
      qn: data.qn,
      codec: data.codec,
      kind: data.kind,
      epId: data.epId
    })
  } catch {
    return null
  }
}

/**
 * 判断现有文件的身份元数据是否与当前任务一致：
 * - bvid + cid 必须同时存在且完全一致；
 * - 当前任务能确定的字段（kind / epId / qn / codec）必须在元数据中存在且一致；
 * - 当前任务无法确定的字段不参与比较。
 */
export function isSameVideoIdentity(
  metadata: VideoIdentity | null | undefined,
  expected: VideoIdentity | null | undefined
): boolean {
  if (!metadata || !expected) return false
  if (!metadata.bvid || metadata.bvid !== expected.bvid) return false
  if (!metadata.cid || metadata.cid !== expected.cid) return false

  if (expected.kind && metadata.kind !== expected.kind) return false
  if (expected.epId != null && metadata.epId !== expected.epId) return false
  if (expected.qn != null && metadata.qn !== expected.qn) return false
  if (expected.codec && metadata.codec !== expected.codec) return false
  return true
}

type BoxHeader = { type: string; size: number; headerSize: number }

function parseBoxHeader(buffer: Buffer, offset: number, limit: number): BoxHeader | null {
  if (offset + 8 > limit) return null
  let size = buffer.readUInt32BE(offset)
  const type = buffer.toString('latin1', offset + 4, offset + 8)
  let headerSize = 8
  if (size === 1) {
    if (offset + 16 > limit) return null
    const large = buffer.readBigUInt64BE(offset + 8)
    if (large > BigInt(Number.MAX_SAFE_INTEGER)) return null
    size = Number(large)
    headerSize = 16
  } else if (size === 0) {
    size = limit - offset
  }
  if (size < headerSize || offset + size > limit) return null
  return { type, size, headerSize }
}

function findChildBox(buffer: Buffer, target: string): Buffer | null {
  let offset = 0
  while (offset + 8 <= buffer.length) {
    const header = parseBoxHeader(buffer, offset, buffer.length)
    if (!header) return null
    const payloadStart = offset + header.headerSize
    const payloadEnd = offset + header.size
    if (header.type === target) return buffer.subarray(payloadStart, payloadEnd)
    offset = payloadEnd
  }
  return null
}

async function readTopLevelBox(filePath: string, target: string): Promise<Buffer | null> {
  const handle = await fs.open(filePath, 'r')
  try {
    const stat = await handle.stat()
    const headerBuffer = Buffer.alloc(16)
    let offset = 0
    while (offset + 8 <= stat.size) {
      const { bytesRead } = await handle.read(headerBuffer, 0, 16, offset)
      if (bytesRead < 8) return null
      let size = headerBuffer.readUInt32BE(0)
      const type = headerBuffer.toString('latin1', 4, 8)
      let headerSize = 8
      if (size === 1) {
        if (bytesRead < 16) return null
        const large = headerBuffer.readBigUInt64BE(8)
        if (large > BigInt(Number.MAX_SAFE_INTEGER)) return null
        size = Number(large)
        headerSize = 16
      } else if (size === 0) {
        size = stat.size - offset
      }
      if (size < headerSize || offset + size > stat.size) return null
      if (type === target) {
        const payloadSize = size - headerSize
        if (payloadSize <= 0 || payloadSize > 64 * 1024 * 1024) return null
        const payload = Buffer.alloc(payloadSize)
        await handle.read(payload, 0, payloadSize, offset + headerSize)
        return payload
      }
      offset += size
    }
    return null
  } finally {
    await handle.close()
  }
}

/** 从 MP4 的 moov/udta/BLMX 读取视频身份元数据；旧文件没有该 box 时返回 null */
export async function readVideoIdentityFromMp4(filePath: string): Promise<VideoIdentity | null> {
  try {
    const moov = await readTopLevelBox(filePath, 'moov')
    if (!moov) return null
    const udta = findChildBox(moov, 'udta')
    if (!udta) return null
    const box = findChildBox(udta, VIDEO_IDENTITY_BOX_TYPE)
    if (!box) return null
    const raw = box.toString('utf8').replace(/\0+$/g, '').trim()
    return parseVideoIdentity(raw)
  } catch {
    return null
  }
}

/** 给已存在的 MP4 原地补充/更新身份元数据（主要用于 durl 下载完成后的文件） */
export function writeVideoIdentityInPlace(mp4boxPath: string, filePath: string, metadata: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(mp4boxPath, ['-udta', `0:type=${VIDEO_IDENTITY_BOX_TYPE}:str=${metadata}`, filePath], {
      windowsHide: true,
      stdio: 'pipe'
    })
    let stderr = ''
    child.stderr?.on('data', chunk => {
      stderr += chunk.toString()
    })
    child.once('error', reject)
    child.once('close', code => {
      if (code === 0) resolve()
      else reject(new Error(`写入视频元数据失败: ${stderr.trim() || `MP4Box 退出码 ${code}`}`))
    })
  })
}
