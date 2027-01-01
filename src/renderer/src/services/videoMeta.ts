import { fetchVideoDetail } from '@renderer/services/library'

export type VideoMeta = {
  uname: string
}

const cache = new Map<string, Promise<VideoMeta | null>>()

export function getVideoMeta(bvid: string): Promise<VideoMeta | null> {
  if (!bvid) return Promise.resolve(null)
  let pending = cache.get(bvid)
  if (!pending) {
    pending = fetchVideoDetail(bvid)
      .then(detail => ({
        uname: detail.owner?.name?.trim() || ''
      }))
      .catch(() => null)
    cache.set(bvid, pending)
  }
  return pending
}
