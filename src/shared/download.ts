export const DOWNLOAD_QN_VALUES = [16, 32, 64, 80, 112, 116, 120] as const
export type DownloadQn = (typeof DOWNLOAD_QN_VALUES)[number]

export const DOWNLOAD_CODEC_VALUES = ['avc', 'hevc', 'av1'] as const
export type DownloadCodecPref = (typeof DOWNLOAD_CODEC_VALUES)[number]

export const DOWNLOAD_QN_OPTIONS: { qn: DownloadQn; label: string }[] = [
  { qn: 16, label: '360P' },
  { qn: 32, label: '480P' },
  { qn: 64, label: '720P' },
  { qn: 80, label: '1080P' },
  { qn: 112, label: '1080P+' },
  { qn: 116, label: '1080P 60帧' },
  { qn: 120, label: '4K' }
]

export const DOWNLOAD_CODEC_OPTIONS: { value: DownloadCodecPref; label: string }[] = [
  { value: 'avc', label: 'AVC（兼容优先）' },
  { value: 'hevc', label: 'HEVC' },
  { value: 'av1', label: 'AV1' }
]

export const CODEC_ID = {
  avc: 7,
  hevc: 12,
  av1: 13
} as const

/** 将 B 站 codecid 或字符串编码值归一化为 avc / hevc / av1 */
export function codecNameFromId(value: unknown): DownloadCodecPref | undefined {
  if (value == null || value === '') return undefined
  const n = Number(value)
  if (n === CODEC_ID.avc) return 'avc'
  if (n === CODEC_ID.hevc) return 'hevc'
  if (n === CODEC_ID.av1) return 'av1'
  const text = String(value).trim().toLowerCase()
  return (DOWNLOAD_CODEC_VALUES as readonly string[]).includes(text) ? (text as DownloadCodecPref) : undefined
}

export type DashMedia = {
  id?: number
  codecid?: number
  bandwidth?: number
  baseUrl?: string
  base_url?: string
  backupUrl?: string[]
  backup_url?: string[]
}

export function downloadTaskId(bvid: string, cid: number): string {
  return `${bvid}:${cid}`
}

export type DownloadQualitiesQuery = {
  bvid: string
  cid: number
  kind?: 'ugc' | 'ogv'
  epId?: number
}

export type PlayUrlQualitySource = {
  dash?: { video?: Array<{ id?: number }> }
  accept_quality?: number[]
  support_formats?: Array<{ quality?: number }>
  quality?: number
}

export function clampDownloadQn(value: unknown): DownloadQn {
  const n = Number(value)
  return (DOWNLOAD_QN_VALUES as readonly number[]).includes(n) ? (n as DownloadQn) : 80
}

export function isDownloadQn(value: unknown): value is DownloadQn {
  return (DOWNLOAD_QN_VALUES as readonly number[]).includes(Number(value))
}

/**
 * 从 playurl 提取本应用支持、且该片实际存在的清晰度（升序）。
 * 文档里「支持的清晰度」是 accept_quality / support_formats；dash.video[].id 是同套 qn。
 * 只信 dash 会漏掉未进 DOWNLOAD_QN_VALUES 的流旁边、但仍在 accept_quality 里的档（如 116/120）。
 */
export function extractDownloadQns(playData: PlayUrlQualitySource): DownloadQn[] {
  const values: number[] = []
  for (const stream of playData.dash?.video ?? []) {
    if (typeof stream.id === 'number') values.push(stream.id)
  }
  for (const item of playData.accept_quality ?? []) {
    if (typeof item === 'number') values.push(item)
  }
  for (const item of playData.support_formats ?? []) {
    if (typeof item.quality === 'number') values.push(item.quality)
  }
  if (typeof playData.quality === 'number') values.push(playData.quality)
  return uniqueDownloadQns(values)
}

/** 默认选不超过偏好的最高可用档；全部高于偏好时取该片最高档 */
export function pickPreferredDownloadQn(available: readonly DownloadQn[], preferred: DownloadQn): DownloadQn {
  if (available.length === 0) return preferred
  const atOrBelow = available.filter(qn => qn <= preferred)
  if (atOrBelow.length > 0) return Math.max(...atOrBelow) as DownloadQn
  return Math.max(...available) as DownloadQn
}

function uniqueDownloadQns(values: readonly number[]): DownloadQn[] {
  return [...new Set(values)].filter(isDownloadQn).sort((a, b) => a - b)
}

export function clampDownloadCodec(value: unknown): DownloadCodecPref {
  return (DOWNLOAD_CODEC_VALUES as readonly string[]).includes(String(value)) ? (value as DownloadCodecPref) : 'avc'
}

export function dashMediaUrl(stream: DashMedia): string | undefined {
  return stream.baseUrl || stream.base_url
}

export function dashMediaBackups(stream: DashMedia): string[] {
  return stream.backupUrl || stream.backup_url || []
}

export function codecPreferenceOrder(pref: DownloadCodecPref): number[] {
  if (pref === 'hevc') return [CODEC_ID.hevc, CODEC_ID.avc, CODEC_ID.av1]
  if (pref === 'av1') return [CODEC_ID.av1, CODEC_ID.hevc, CODEC_ID.avc]
  return [CODEC_ID.avc, CODEC_ID.hevc, CODEC_ID.av1]
}

export function pickDashVideo(videos: DashMedia[], qn: number, codec: DownloadCodecPref): DashMedia | undefined {
  const usable = videos.filter(item => dashMediaUrl(item) && typeof item.id === 'number')
  if (usable.length === 0) return undefined

  const order = codecPreferenceOrder(codec)
  const codecRank = (codecid?: number): number => {
    const index = order.indexOf(codecid ?? -1)
    return index === -1 ? order.length : index
  }

  const atOrBelow = usable.filter(item => (item.id ?? 0) <= qn)
  const pool = atOrBelow.length > 0 ? atOrBelow : usable

  return [...pool].sort((a, b) => {
    const qnDiff = (b.id ?? 0) - (a.id ?? 0)
    if (qnDiff !== 0) return qnDiff
    return codecRank(a.codecid) - codecRank(b.codecid)
  })[0]
}

/** 优先普通 AAC（id <= 30280），避开杜比/Hi-Res */
export function pickDashAudio(audios: DashMedia[]): DashMedia | undefined {
  const usable = audios.filter(item => dashMediaUrl(item))
  if (usable.length === 0) return undefined
  const regular = usable.filter(item => (item.id ?? 0) > 0 && (item.id ?? 0) <= 30280)
  const pool = regular.length > 0 ? regular : usable
  return [...pool].sort((a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0))[0]
}

export type StreamProgressInput = {
  received: number
  total: number
  completed?: boolean
}

/**
 * 计算下载总进度（0-100）。
 * DASH 按音视频两路合计字节加权；在任一路尚无有效总大小前返回 0，避免单路先就绪导致虚高回退。
 */
export function calculateDownloadProgress(
  mode: 'dash' | 'durl' | undefined,
  streams: {
    video?: StreamProgressInput
    audio?: StreamProgressInput
    durl?: StreamProgressInput
  }
): number {
  const effectiveTotal = (stream?: StreamProgressInput): number => {
    if (!stream) return 0
    if (stream.total > 0) return stream.total
    return stream.completed ? Math.max(0, stream.received) : 0
  }

  if (mode === 'durl') {
    const stream = streams.durl
    if (!stream) return 0
    if (stream.completed && stream.total <= 0) return 100
    const total = effectiveTotal(stream)
    if (total <= 0) return 0
    const received = stream.completed ? total : Math.min(total, Math.max(0, stream.received))
    return Math.min(100, Math.round((received / total) * 100))
  }

  const video = streams.video
  const audio = streams.audio
  if (!video || !audio) return 0
  if (video.completed && audio.completed) return 100

  const videoTotal = effectiveTotal(video)
  const audioTotal = effectiveTotal(audio)
  if (videoTotal <= 0 || audioTotal <= 0) return 0

  const videoReceived = video.completed ? videoTotal : Math.min(videoTotal, Math.max(0, video.received))
  const audioReceived = audio.completed ? audioTotal : Math.min(audioTotal, Math.max(0, audio.received))
  return Math.min(100, Math.round(((videoReceived + audioReceived) / (videoTotal + audioTotal)) * 100))
}

/**
 * 计算下载已接收/总字节（DASH 为音视频合计，durl 为单路）。
 * 总大小未知时 total 为 0；completed 流沿用有效总大小规则，兼容 416 续传。
 */
export function calculateDownloadBytes(
  mode: 'dash' | 'durl' | undefined,
  streams: {
    video?: StreamProgressInput
    audio?: StreamProgressInput
    durl?: StreamProgressInput
  }
): { received: number; total: number } {
  const effectiveTotal = (stream?: StreamProgressInput): number => {
    if (!stream) return 0
    if (stream.total > 0) return stream.total
    return stream.completed ? Math.max(0, stream.received) : 0
  }
  const effectiveReceived = (stream?: StreamProgressInput): number => {
    if (!stream) return 0
    const total = effectiveTotal(stream)
    if (stream.completed && total > 0) return total
    return Math.max(0, stream.received)
  }

  if (mode === 'durl') {
    const stream = streams.durl
    if (!stream) return { received: 0, total: 0 }
    return { received: effectiveReceived(stream), total: effectiveTotal(stream) }
  }

  const video = streams.video
  const audio = streams.audio
  const received = effectiveReceived(video) + effectiveReceived(audio)
  const videoTotal = effectiveTotal(video)
  const audioTotal = effectiveTotal(audio)
  if (!video || !audio || videoTotal <= 0 || audioTotal <= 0) {
    return { received, total: 0 }
  }
  return { received, total: videoTotal + audioTotal }
}

export function isDownloadRecordMissing(record: {
  status: string
  outputPath?: string | null
  fileExists?: boolean
}): boolean {
  if (record.status === 'missing') return true
  if (record.status === 'completed' && (!record.outputPath || record.fileExists === false)) return true
  return false
}
