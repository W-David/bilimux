export const SPARKLE_FEED_URL = 'https://github.com/W-David/bilimux/releases/latest/download/appcast.xml'

export interface UpdateProgress {
  percent: number
  transferred?: number
  total?: number
  phase?: 'download' | 'apply'
}
