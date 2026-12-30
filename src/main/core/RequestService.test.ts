import type { BiliResponseType } from '@shared/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type HttpClient from './HttpClient'
import RequestService, { type RequestPolicy } from './RequestService'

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

function ok<T>(data: T): BiliResponseType<T> {
  return { code: 0, message: '0', ttl: 1, data }
}

function makeClient(getImpl: (url: string, options?: unknown) => Promise<BiliResponseType>) {
  return { get: vi.fn(getImpl) } as unknown as HttpClient & { get: ReturnType<typeof vi.fn> }
}

const VIEW_URL = 'https://api.bilibili.com/x/web-interface/view'
const SLOW_POLICY: RequestPolicy[] = [
  { host: 'api.bilibili.com', pathname: '/x/web-interface/view', ttlMs: 10_000, minDurationMs: 300 }
]

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('RequestService', () => {
  it('缓存命中后不再发起网络请求，且缓存命中不补足最小耗时', async () => {
    const client = makeClient(async () => ok({ bvid: 'BVcache1' }))
    const service = new RequestService(client, SLOW_POLICY)

    const first = service.get(VIEW_URL, { searchParams: { bvid: 'BVcache1' } })
    await vi.advanceTimersByTimeAsync(300)
    const firstResult = await first
    expect(client.get).toHaveBeenCalledTimes(1)

    let settled = false
    const second = service.get(VIEW_URL, { searchParams: { bvid: 'BVcache1' } }).then(value => {
      settled = true
      return value
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(true)
    expect(await second).toBe(firstResult)
    expect(client.get).toHaveBeenCalledTimes(1)
  })

  it('参数顺序不同但语义相同的请求命中同一个缓存 key', async () => {
    const client = makeClient(async () => ok({ list: [] }))
    const url = 'https://api.bilibili.com/x/player/pagelist'
    const policies: RequestPolicy[] = [
      { host: 'api.bilibili.com', pathname: '/x/player/pagelist', ttlMs: 10_000, minDurationMs: 0 }
    ]
    const svc = new RequestService(client, policies)

    await svc.get(url, { searchParams: { bvid: 'BV1', pn: 1, ps: 20 } })
    await svc.get(url, { searchParams: { ps: 20, pn: 1, bvid: 'BV1' } })
    expect(client.get).toHaveBeenCalledTimes(1)
  })

  it('网络请求快于下限时补足到 minDurationMs 再返回', async () => {
    const client = makeClient(async () => ok({ fast: true }))
    const service = new RequestService(client, SLOW_POLICY)
    let settled = false
    const request = service.get(VIEW_URL, { searchParams: { bvid: 'BVfast' } }).then(value => {
      settled = true
      return value
    })

    await vi.advanceTimersByTimeAsync(299)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)
    expect(await request).toEqual(ok({ fast: true }))
  })

  it('慢于下限的网络请求不再额外等待', async () => {
    const pending = deferred<BiliResponseType>()
    const client = makeClient(() => pending.promise)
    const service = new RequestService(client, SLOW_POLICY)
    let settled = false
    const request = service.get(VIEW_URL, { searchParams: { bvid: 'BVslow' } }).then(value => {
      settled = true
      return value
    })

    await vi.advanceTimersByTimeAsync(400)
    expect(settled).toBe(false)
    pending.resolve(ok({ slow: true }))
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(true)
    expect(await request).toEqual(ok({ slow: true }))
  })

  it('并发请求同一 key 时只发起一次网络请求', async () => {
    const pending = deferred<BiliResponseType>()
    const client = makeClient(() => pending.promise)
    const service = new RequestService(client, SLOW_POLICY)
    const first = service.get(VIEW_URL, { searchParams: { bvid: 'BVrace' } })
    const second = service.get(VIEW_URL, { searchParams: { bvid: 'BVrace' } })
    expect(client.get).toHaveBeenCalledTimes(1)

    pending.resolve(ok({ race: true }))
    await vi.advanceTimersByTimeAsync(300)
    const [a, b] = await Promise.all([first, second])
    expect(a).toEqual(ok({ race: true }))
    expect(b).toBe(a)
  })

  it('TTL 过期后重新请求并更新缓存', async () => {
    const policies: RequestPolicy[] = [
      { host: 'api.bilibili.com', pathname: '/x/web-interface/view', ttlMs: 1000, minDurationMs: 0 }
    ]
    const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
    const service = new RequestService(client, policies)

    await service.get(VIEW_URL, { searchParams: { bvid: 'BVttl' } })
    await service.get(VIEW_URL, { searchParams: { bvid: 'BVttl' } })
    expect(client.get).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1001)
    await service.get(VIEW_URL, { searchParams: { bvid: 'BVttl' } })
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('网络异常不写缓存，且后续请求可重试成功', async () => {
    const client = makeClient(async () => ok({ retry: true }))
    client.get.mockRejectedValueOnce(new Error('网络错误'))
    const service = new RequestService(client, SLOW_POLICY)
    const params = { searchParams: { bvid: 'BVfail' } }

    const first = service.get(VIEW_URL, params)
    const rejection = expect(first).rejects.toThrow('网络错误')
    await vi.advanceTimersByTimeAsync(300)
    await rejection

    const second = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(300)
    expect(await second).toEqual(ok({ retry: true }))
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('业务 code 非 0 的响应不写缓存', async () => {
    const client = makeClient(async () => ok({ recovered: true }))
    client.get.mockResolvedValueOnce({ code: -404, message: '啥都木有', ttl: 0, data: null })
    const service = new RequestService(client, SLOW_POLICY)
    const params = { searchParams: { bvid: 'BVerrcode' } }

    const first = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(300)
    expect(await first).toMatchObject({ code: -404 })

    const second = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(300)
    expect(await second).toEqual(ok({ recovered: true }))
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('noCache 跳过缓存读取，成功后回写缓存', async () => {
    const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
    const service = new RequestService(client, SLOW_POLICY)
    const params = { searchParams: { bvid: 'BVforce' } }

    const first = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(300)
    await first
    expect(client.get).toHaveBeenCalledTimes(1)

    const forced = service.get(VIEW_URL, { ...params, noCache: true })
    await vi.advanceTimersByTimeAsync(300)
    await forced
    expect(client.get).toHaveBeenCalledTimes(2)

    const cached = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(0)
    await cached
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('非白名单接口不缓存也不延时', async () => {
    const client = makeClient(async () => ok({ nav: true }))
    const service = new RequestService(client, SLOW_POLICY)
    const url = 'https://api.bilibili.com/x/web-interface/nav'
    let settled = false
    const first = service.get(url).then(value => {
      settled = true
      return value
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(true)
    await first
    await service.get(url)
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('clear 清空缓存，且清空前在途的旧请求完成后不会回写缓存', async () => {
    const pending = deferred<BiliResponseType>()
    const client = makeClient(() => pending.promise)
    const service = new RequestService(client, SLOW_POLICY)
    const params = { searchParams: { bvid: 'BVclear' } }
    const oldRequest = service.get(VIEW_URL, params)

    service.clear()
    pending.resolve(ok({ stale: true }))
    await vi.advanceTimersByTimeAsync(300)
    await oldRequest

    const nextPending = deferred<BiliResponseType>()
    client.get.mockReturnValueOnce(nextPending.promise)
    const freshRequest = service.get(VIEW_URL, params)
    await vi.advanceTimersByTimeAsync(0)
    expect(client.get).toHaveBeenCalledTimes(2)
    nextPending.resolve(ok({ fresh: true }))
    await vi.advanceTimersByTimeAsync(300)
    expect(await freshRequest).toEqual(ok({ fresh: true }))
  })

  it('cached 通用入口支持业务级缓存与去重', async () => {
    const loader = vi.fn(async () => [80, 112])
    const service = new RequestService(
      makeClient(async () => ok(null)),
      SLOW_POLICY
    )
    const policy = { ttlMs: 10_000, minDurationMs: 0 }
    const first = await service.cached('qualities:BV1:1', policy, loader)
    const second = await service.cached('qualities:BV1:1', policy, loader)
    expect(first).toEqual([80, 112])
    expect(second).toBe(first)
    expect(loader).toHaveBeenCalledTimes(1)

    service.clear()
    await service.cached('qualities:BV1:1', policy, loader)
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
