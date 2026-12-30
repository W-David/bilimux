import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getVideoView: vi.fn(),
  getFavoriteFolders: vi.fn(),
  getCreatedFavoriteFolders: vi.fn(),
  getFavoriteFolderInfo: vi.fn(),
  getFavoriteResources: vi.fn(),
  getBangumiFollowList: vi.fn(),
  getBangumiSeason: vi.fn()
}))

vi.mock('@renderer/api/network', () => ({
  getVideoView: mocks.getVideoView,
  getFavoriteFolders: mocks.getFavoriteFolders,
  getCreatedFavoriteFolders: mocks.getCreatedFavoriteFolders,
  getFavoriteFolderInfo: mocks.getFavoriteFolderInfo,
  getFavoriteResources: mocks.getFavoriteResources,
  getBangumiFollowList: mocks.getBangumiFollowList,
  getBangumiSeason: mocks.getBangumiSeason
}))

import { fetchVideoDetail, peekVideoDetail } from './library'

type Deferred<T> = {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function viewResponse(bvid: string, desc = '视频简介') {
  return {
    code: 0,
    message: '0',
    data: {
      bvid,
      title: `标题 ${bvid}`,
      pic: 'https://i0.hdslb.com/bfs/archive/cover.jpg',
      desc,
      pubdate: 1700000000,
      duration: 120,
      owner: { mid: 1, name: '测试 UP', face: '' },
      desc_v2: []
    }
  }
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('fetchVideoDetail', () => {
  it('成功结果进入缓存，重复调用不再请求', async () => {
    mocks.getVideoView.mockResolvedValueOnce(viewResponse('BVcache1'))

    const first = await fetchVideoDetail('BVcache1')
    expect(first.desc).toBe('视频简介')
    expect(peekVideoDetail('BVcache1')).toEqual(first)

    const second = await fetchVideoDetail('BVcache1')
    expect(second).toEqual(first)
    expect(mocks.getVideoView).toHaveBeenCalledTimes(1)
  })

  it('并发请求同一 bvid 时共享同一个进行中的 Promise', async () => {
    const pending = deferred<ReturnType<typeof viewResponse>>()
    mocks.getVideoView.mockReturnValueOnce(pending.promise)

    const first = fetchVideoDetail('BVrace1')
    const second = fetchVideoDetail('BVrace1')
    expect(mocks.getVideoView).toHaveBeenCalledTimes(1)

    pending.resolve(viewResponse('BVrace1'))
    const [a, b] = await Promise.all([first, second])
    expect(a).toBe(b)
    expect(mocks.getVideoView).toHaveBeenCalledTimes(1)
    expect(peekVideoDetail('BVrace1')?.bvid).toBe('BVrace1')
  })

  it('失败请求不进入缓存，后续可重试成功', async () => {
    mocks.getVideoView.mockRejectedValueOnce(new Error('网络错误')).mockResolvedValueOnce(viewResponse('BVfail1'))

    await expect(fetchVideoDetail('BVfail1')).rejects.toThrow('网络错误')
    expect(peekVideoDetail('BVfail1')).toBeUndefined()

    const retry = await fetchVideoDetail('BVfail1')
    expect(retry.bvid).toBe('BVfail1')
    expect(mocks.getVideoView).toHaveBeenCalledTimes(2)
  })

  it('接口返回非 0 code 时抛错且不写入缓存', async () => {
    mocks.getVideoView.mockResolvedValueOnce({ code: -404, message: '啥都木有', data: null })

    await expect(fetchVideoDetail('BVerr1')).rejects.toThrow('啥都木有')
    expect(peekVideoDetail('BVerr1')).toBeUndefined()
  })
})
