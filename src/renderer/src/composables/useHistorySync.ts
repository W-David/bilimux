import { useConvertStore } from '@renderer/store/convert'
import { useDownloadStore } from '@renderer/store/download'

const SYNC_THROTTLE_MS = 1500
const MISSING_FILE_KEYWORDS = ['不存在', '已被删除', '已不在原位置', '找不到']

let lastSyncAt = 0
let inflight: Promise<void> | null = null

export function isMissingFileMessage(message: string): boolean {
  return MISSING_FILE_KEYWORDS.some(keyword => message.includes(keyword))
}

export async function syncLocalHistory(options?: { force?: boolean }): Promise<void> {
  const force = Boolean(options?.force)
  const now = Date.now()
  if (!force && now - lastSyncAt < SYNC_THROTTLE_MS) return
  if (inflight) return inflight

  lastSyncAt = now
  const downloadStore = useDownloadStore()
  const convertStore = useConvertStore()
  const tasks: Promise<void>[] = [downloadStore.loadHistory()]
  if (convertStore.runStatus !== 'scanning') {
    tasks.push(convertStore.loadHistory())
  }

  inflight = Promise.all(tasks)
    .then(() => undefined)
    .finally(() => {
      inflight = null
    })
  return inflight
}
