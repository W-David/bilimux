export type BiliImagePreset = 'raw' | 'avatar' | 'thumb' | 'card' | 'poster' | 'preview'

const PRESET_WIDTH: Record<Exclude<BiliImagePreset, 'raw'>, number> = {
  avatar: 160,
  thumb: 280,
  card: 672,
  poster: 400,
  preview: 960
}

const IMAGE_SHARD_RE = /^i\d+\.hdslb\.com$/i
const BILI_CDN_RE = /(^|\.)(hdslb|biliimg)\.com$/i
const FORMATTABLE_EXT_RE = /\.(jpe?g|png|webp|avif)$/i

/**
 * 统一规范封面地址为 https
 */
export function normalizeCoverUrl(url?: string): string {
  const trimmed = url?.trim() ?? ''
  if (!trimmed) return ''
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  return trimmed.replace(/^http:\/\//i, 'https://')
}

/**
 * 按展示场景生成 B 站图床缩略 WebP 地址，并将 iN.hdslb.com 归一到 i0.hdslb.com
 * 以复用 HTTP/2 连接和浏览器缓存。仅对无 query 的 /bfs/ 栅格图附加宽度参数。
 */
export function formatBiliImage(url?: string, preset: BiliImagePreset = 'raw'): string {
  const normalized = normalizeCoverUrl(url)
  if (!normalized || preset === 'raw') return normalized

  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    return normalized
  }

  if (parsed.protocol !== 'https:') return normalized

  const isImageShard = IMAGE_SHARD_RE.test(parsed.hostname)
  const isBiliCdn = isImageShard || BILI_CDN_RE.test(parsed.hostname)
  if (!isBiliCdn || !parsed.pathname.startsWith('/bfs/')) return normalized

  if (isImageShard) {
    parsed.hostname = 'i0.hdslb.com'
  }

  if (parsed.search === '') {
    const cleanPath = parsed.pathname.replace(/@[^/]*$/, '')
    if (FORMATTABLE_EXT_RE.test(cleanPath)) {
      parsed.pathname = `${cleanPath}@${PRESET_WIDTH[preset]}w.webp`
    }
  }

  return parsed.toString()
}

export const BILI_IMG_PROTOCOL = 'bilimux-img'

const BILI_IMAGE_HOST_RE = /(^|\.)(hdslb|biliimg|bilibili)\.com$/i

export function isBiliImageHost(hostname: string): boolean {
  return BILI_IMAGE_HOST_RE.test(hostname)
}

export function toCachedRemoteImageUrl(url?: string, preset: BiliImagePreset = 'raw'): string {
  const formatted = formatBiliImage(url, preset)
  if (!formatted) return ''

  let parsed: URL
  try {
    parsed = new URL(formatted)
  } catch {
    return formatted
  }

  if (parsed.protocol === 'https:' && isBiliImageHost(parsed.hostname)) {
    return `${BILI_IMG_PROTOCOL}://remote?u=${encodeURIComponent(formatted)}`
  }
  return formatted
}

export function toLocalImageUrl(localPath?: string): string {
  const trimmed = localPath?.trim() ?? ''
  if (!trimmed) return ''
  return `${BILI_IMG_PROTOCOL}://local?p=${encodeURIComponent(trimmed)}`
}
