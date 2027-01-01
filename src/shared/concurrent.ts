export const CONCURRENT_OPTIONS = [1, 2, 4, 8] as const
export type ConcurrentCount = (typeof CONCURRENT_OPTIONS)[number]

export const DOWNLOAD_TASK_OPTIONS = [1, 2, 4] as const
export type DownloadTaskCount = (typeof DOWNLOAD_TASK_OPTIONS)[number]

export const DOWNLOAD_THREAD_OPTIONS = [1, 2, 4] as const
export type DownloadThreadCount = (typeof DOWNLOAD_THREAD_OPTIONS)[number]

/** 下载任务并发数收敛到 1/2/4 */
export function clampDownloadTaskCount(value: unknown): DownloadTaskCount {
  const n = Math.trunc(Number(value))
  if (n >= 4) return 4
  if (n >= 2) return 2
  return 1
}

/** 单文件分片线程数收敛到 1/2/4 */
export function clampDownloadThreads(value: unknown): DownloadThreadCount {
  const n = Math.trunc(Number(value))
  if (n >= 4) return 4
  if (n >= 2) return 2
  return 1
}

/** 将配置值收敛到 1/2/4/8；旧的 16 会落到 8 */
export function clampConcurrent(value: unknown): ConcurrentCount {
  const n = Math.trunc(Number(value))
  if ((CONCURRENT_OPTIONS as readonly number[]).includes(n)) return n as ConcurrentCount
  if (n >= 8) return 8
  if (n >= 4) return 4
  if (n >= 2) return 2
  return 1
}
