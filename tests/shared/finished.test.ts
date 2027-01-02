import {
  buildFinishedCacheItems,
  buildFinishedDownloadItems,
  countPendingConvertTasks,
  filterAndSortFinishedItems,
  formatFinishedCountBadge,
  qnShortLabel,
  type FinishedCacheInput
} from '@shared/finished'
import type { DownloadHistoryRecord } from '@shared/types'
import { describe, expect, it } from 'vitest'

function dlRecord(overrides: Partial<DownloadHistoryRecord> = {}): DownloadHistoryRecord {
  return {
    bvid: 'BV1aaa',
    cid: 101,
    page: 1,
    part: '',
    title: '测试视频',
    folderName: '默认收藏夹',
    cover: 'https://i0.hdslb.com/bfs/archive/test.jpg',
    uname: '测试UP',
    unameFace: '',
    outputPath: '/downloads/test.mp4',
    fileSize: 1000,
    status: 'completed',
    downloadedAt: 1000,
    updatedAt: 1000,
    durationMs: 100,
    errorMessage: '',
    fileExists: true,
    ...overrides
  }
}

function cacheTask(overrides: Partial<FinishedCacheInput> = {}): FinishedCacheInput {
  return {
    bvid: 'BV1ccc',
    type: 'ugc',
    title: '缓存视频',
    uname: 'UP主',
    groupTitle: '',
    coverUrl: '',
    coverPath: '/cache/cover.jpg',
    outputPath: '/convert/test.mp4',
    fileSize: 2048,
    status: 'success',
    fileExists: true,
    sourceExists: true,
    completedAt: 2000,
    updatedAt: 2000,
    ...overrides
  }
}

describe('finished shared helpers', () => {
  it('formats short qn labels including 1080P60', () => {
    expect(qnShortLabel(120)).toBe('4K')
    expect(qnShortLabel(116)).toBe('1080P60')
    expect(qnShortLabel(80)).toBe('1080P')
    expect(qnShortLabel(undefined)).toBe('')
    expect(qnShortLabel(999)).toBe('')
  })

  it('counts only pending cache tasks whose source directory exists', () => {
    expect(
      countPendingConvertTasks([
        { status: 'scanned', sourceExists: true },
        { status: 'missing', sourceExists: true },
        { status: 'fail', sourceExists: true },
        { status: 'interrupted', sourceExists: true },
        { status: 'scanned', sourceExists: false },
        { status: 'success', sourceExists: true },
        { status: 'skipped', sourceExists: true },
        { status: 'waiting', sourceExists: true }
      ])
    ).toBe(4)
  })

  it('filters out non-completed or missing download records and builds single/multi UGC items', () => {
    const items = buildFinishedDownloadItems([
      dlRecord({ bvid: 'BV1single', cid: 1, title: '单P作品', fileSize: 500, qn: 120 }),
      dlRecord({ bvid: 'BV1missing', cid: 2, title: '缺失作品', fileExists: false }),
      dlRecord({ bvid: 'BV1paused', cid: 3, title: '暂停作品', status: 'paused' }),
      dlRecord({ bvid: 'BV1nopath', cid: 4, title: '无路径作品', outputPath: null }),
      dlRecord({
        bvid: 'BV1multi',
        cid: 202,
        page: 2,
        pages: 5,
        part: '第二章',
        title: '多P课程',
        fileSize: 800,
        qn: 80,
        downloadedAt: 3000
      }),
      dlRecord({
        bvid: 'BV1multi',
        cid: 201,
        page: 1,
        pages: 5,
        part: '第一章',
        title: '多P课程',
        fileSize: 600,
        qn: 116,
        downloadedAt: 2000
      })
    ])

    expect(items).toHaveLength(2)
    const single = items.find(i => i.bvid === 'BV1single')!
    expect(single.kind).toBe('single')
    expect(formatFinishedCountBadge(single)).toBe('')
    expect(single.qn).toBe(120)

    const multi = items.find(i => i.bvid === 'BV1multi')!
    expect(multi.kind).toBe('multi')
    expect(multi.totalSize).toBe(1400)
    expect(multi.completedAt).toBe(3000)
    expect(multi.qn).toBe(116)
    expect(multi.episodes.map(e => e.badge)).toEqual(['P1', 'P2'])
    expect(formatFinishedCountBadge(multi)).toBe('已存 2/5P')
  })

  it('shows full badge when all UGC parts are stored', () => {
    const [multi] = buildFinishedDownloadItems([
      dlRecord({ bvid: 'BV1full', cid: 1, page: 1, pages: 2, title: '全集' }),
      dlRecord({ bvid: 'BV1full', cid: 2, page: 2, pages: 2, title: '全集' })
    ])
    expect(formatFinishedCountBadge(multi)).toBe('全 2P')
  })

  it('groups OGV bangumi and cinema episodes across distinct bvids', () => {
    const items = buildFinishedDownloadItems([
      dlRecord({
        bvid: 'BV1ep2',
        cid: 12,
        page: 2,
        part: '第二话标题',
        title: '原创动画',
        kind: 'ogv',
        ogvCategory: 'bangumi'
      }),
      dlRecord({
        bvid: 'BV1ep1',
        cid: 11,
        page: 1,
        part: '第一话标题',
        title: '原创动画',
        kind: 'ogv',
        ogvCategory: 'bangumi'
      }),
      dlRecord({
        bvid: 'BV1cm1',
        cid: 21,
        page: 1,
        part: '轨道窗口',
        title: '原创剧集',
        kind: 'ogv',
        ogvCategory: 'cinema'
      }),
      dlRecord({
        bvid: 'BV1cm2',
        cid: 22,
        page: 2,
        part: '引力弹弓',
        title: '原创剧集',
        kind: 'ogv',
        ogvCategory: 'cinema'
      })
    ])

    expect(items).toHaveLength(2)
    const bangumi = items.find(i => i.kind === 'ogv-bangumi')!
    expect(bangumi.ogvBadge).toBe('番剧')
    expect(bangumi.episodes.map(e => e.badge)).toEqual(['第 1 话', '第 2 话'])
    expect(formatFinishedCountBadge(bangumi)).toBe('已存 2 话')

    const cinema = items.find(i => i.kind === 'ogv-cinema')!
    expect(cinema.ogvBadge).toBe('剧集')
    expect(cinema.episodes.map(e => e.badge)).toEqual(['第 1 集', '第 2 集'])
    expect(formatFinishedCountBadge(cinema)).toBe('已存 2 集')
  })

  it('groups cache items by groupTitle with numeric episode sorting and keeps 1-item groups single', () => {
    const items = buildFinishedCacheItems([
      cacheTask({ bvid: 'BV1g10', groupTitle: '专题合集', title: '第10集', outputPath: '/c/10.mp4', fileSize: 300 }),
      cacheTask({ bvid: 'BV1g2', groupTitle: '专题合集', title: '第2集', outputPath: '/c/2.mp4', fileSize: 200 }),
      cacheTask({ bvid: 'BV1solo', groupTitle: '单独分组', title: '孤立视频', outputPath: '/c/s.mp4', fileSize: 100 }),
      cacheTask({ bvid: 'BV1skip', status: 'skipped', title: '跳过成品', outputPath: '/c/sk.mp4', fileSize: 150 }),
      cacheTask({ bvid: 'BV1miss', fileExists: false, title: '缺失文件', outputPath: '/c/m.mp4' }),
      cacheTask({ bvid: 'BV1scan', status: 'scanned', title: '待扫描', outputPath: '/c/sc.mp4' })
    ])

    expect(items).toHaveLength(3)
    const group = items.find(i => i.kind === 'multi')!
    expect(group.title).toBe('专题合集')
    expect(group.totalSize).toBe(500)
    expect(group.episodes.map(e => e.title)).toEqual(['第2集', '第10集'])
    expect(formatFinishedCountBadge(group)).toBe('全 2集')

    const solo = items.find(i => i.bvid === 'BV1solo')!
    expect(solo.kind).toBe('single')
    expect(solo.subtitle).toBe('UP主')

    expect(items.some(i => i.bvid === 'BV1skip')).toBe(true)
    expect(items.some(i => i.bvid === 'BV1miss' || i.bvid === 'BV1scan')).toBe(false)
  })

  it('filters by type and search query including nested episode titles, and sorts both directions', () => {
    const items = buildFinishedDownloadItems([
      dlRecord({ bvid: 'BV1a', cid: 1, title: 'Alpha', fileSize: 100, downloadedAt: 100 }),
      dlRecord({ bvid: 'BV1b', cid: 2, title: 'Beta', fileSize: 500, downloadedAt: 300, kind: 'ogv' }),
      dlRecord({
        bvid: 'BV1c',
        cid: 3,
        page: 1,
        pages: 2,
        title: 'Gamma',
        part: '隐藏关键词',
        fileSize: 300,
        downloadedAt: 200
      })
    ])

    expect(
      filterAndSortFinishedItems(items, { typeFilter: 'ogv', search: '', sortBy: 'recent', sortDir: 'desc' }).map(
        i => i.title
      )
    ).toEqual(['Beta'])

    expect(
      filterAndSortFinishedItems(items, {
        typeFilter: 'all',
        search: '隐藏关键词',
        sortBy: 'recent',
        sortDir: 'desc'
      }).map(i => i.title)
    ).toEqual(['Gamma'])

    expect(
      filterAndSortFinishedItems(items, { typeFilter: 'all', search: '', sortBy: 'size', sortDir: 'desc' }).map(
        i => i.title
      )
    ).toEqual(['Beta', 'Gamma', 'Alpha'])

    expect(
      filterAndSortFinishedItems(items, { typeFilter: 'all', search: '', sortBy: 'size', sortDir: 'asc' }).map(
        i => i.title
      )
    ).toEqual(['Alpha', 'Gamma', 'Beta'])

    expect(
      filterAndSortFinishedItems(items, { typeFilter: 'all', search: '', sortBy: 'title', sortDir: 'asc' }).map(
        i => i.title
      )
    ).toEqual(['Alpha', 'Beta', 'Gamma'])

    expect(
      filterAndSortFinishedItems(items, { typeFilter: 'all', search: '', sortBy: 'title', sortDir: 'desc' }).map(
        i => i.title
      )
    ).toEqual(['Gamma', 'Beta', 'Alpha'])
  })
})
