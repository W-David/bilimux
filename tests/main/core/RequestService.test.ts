import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { BiliResponseType } from '@shared/types'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type HttpClient from '@main/core/HttpClient'
import RequestCacheStore from '@main/core/RequestCacheStore'
import RequestService, { MIN_REQUEST_DURATION_MS, type RequestPolicy } from '@main/core/RequestService'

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

function tempDbPath(): { dbPath: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimux-request-service-'))
  return {
    dbPath: path.join(dir, 'request-cache.db'),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function waitRequest<T>(promise: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS)
  return promise
}

const VIEW_URL = 'https://api.bilibili.com/x/web-interface/view'
const DEFAULT_POLICIES: RequestPolicy[] = [
  { host: 'api.bilibili.com', pathname: '/x/web-interface/view', ttlMs: 10_000 }
]

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('RequestService', () => {
  it('网络请求统一延时 200ms，缓存命中立即返回', async () => {
    const client = makeClient(async () => ok({ fast: true }))
    const service = new RequestService(client, DEFAULT_POLICIES)
    let settled = false
    const first = service.get(VIEW_URL, { searchParams: { bvid: 'BVdelay' } }).then(value => {
      settled = true
      return value
    })

    await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS - 1)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toBe(true)
    await first

    let cachedSettled = false
    const second = service.get(VIEW_URL, { searchParams: { bvid: 'BVdelay' } }).then(value => {
      cachedSettled = true
      return value
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(cachedSettled).toBe(true)
    await second
  })

  it('网络请求本身超过 200ms 时不再额外等待', async () => {
    const pending = deferred<BiliResponseType>()
    const client = makeClient(() => pending.promise)
    const service = new RequestService(client, DEFAULT_POLICIES)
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

  it('缓存命中后不再发起网络请求', async () => {
    const client = makeClient(async () => ok({ bvid: 'BVcache1' }))
    const service = new RequestService(client, DEFAULT_POLICIES)

    const first = await waitRequest(service.get(VIEW_URL, { searchParams: { bvid: 'BVcache1' } }))
    expect(client.get).toHaveBeenCalledTimes(1)

    const second = await service.get(VIEW_URL, { searchParams: { bvid: 'BVcache1' } })
    expect(second).toBe(first)
    expect(client.get).toHaveBeenCalledTimes(1)
  })

  it('参数顺序不同但语义相同的请求命中同一个缓存 key', async () => {
    const client = makeClient(async () => ok({ list: [] }))
    const policies: RequestPolicy[] = [{ host: 'api.bilibili.com', pathname: '/x/player/pagelist', ttlMs: 10_000 }]
    const service = new RequestService(client, policies)
    const url = 'https://api.bilibili.com/x/player/pagelist'

    await waitRequest(service.get(url, { searchParams: { bvid: 'BV1', pn: 1, ps: 20 } }))
    await service.get(url, { searchParams: { ps: 20, pn: 1, bvid: 'BV1' } })
    expect(client.get).toHaveBeenCalledTimes(1)
  })

  it('并发请求同一 key 时只发起一次网络请求', async () => {
    const pending = deferred<BiliResponseType>()
    const client = makeClient(() => pending.promise)
    const service = new RequestService(client, DEFAULT_POLICIES)
    const params = { searchParams: { bvid: 'BVrace' } }
    const first = service.get(VIEW_URL, params)
    const second = service.get(VIEW_URL, params)
    expect(client.get).toHaveBeenCalledTimes(1)

    pending.resolve(ok({ race: true }))
    await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS)
    const [a, b] = await Promise.all([first, second])
    expect(a).toEqual(ok({ race: true }))
    expect(b).toBe(a)
  })

  it('TTL 过期后重新请求并更新缓存', async () => {
    const policies: RequestPolicy[] = [{ host: 'api.bilibili.com', pathname: '/x/web-interface/view', ttlMs: 1000 }]
    const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
    const service = new RequestService(client, policies)
    const params = { searchParams: { bvid: 'BVttl' } }

    await waitRequest(service.get(VIEW_URL, params))
    await service.get(VIEW_URL, params)
    expect(client.get).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1001)
    await waitRequest(service.get(VIEW_URL, params))
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('网络异常不写缓存，且后续请求可重试成功', async () => {
    const client = makeClient(async () => ok({ retry: true }))
    client.get.mockRejectedValueOnce(new Error('网络错误'))
    const service = new RequestService(client, DEFAULT_POLICIES)
    const params = { searchParams: { bvid: 'BVfail' } }

    const rejection = expect(service.get(VIEW_URL, params)).rejects.toThrow('网络错误')
    await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS)
    await rejection

    const second = await waitRequest(service.get(VIEW_URL, params))
    expect(second).toEqual(ok({ retry: true }))
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('业务 code 非 0 的响应不写缓存', async () => {
    const client = makeClient(async () => ok({ recovered: true }))
    client.get.mockResolvedValueOnce({ code: -404, message: '啥都木有', ttl: 0, data: null })
    const service = new RequestService(client, DEFAULT_POLICIES)
    const params = { searchParams: { bvid: 'BVerrcode' } }

    const first = await waitRequest(service.get(VIEW_URL, params))
    expect(first).toMatchObject({ code: -404 })

    const second = await waitRequest(service.get(VIEW_URL, params))
    expect(second).toEqual(ok({ recovered: true }))
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('noCache 跳过缓存读取，成功后回写缓存', async () => {
    const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
    const service = new RequestService(client, DEFAULT_POLICIES)
    const params = { searchParams: { bvid: 'BVforce' } }

    await waitRequest(service.get(VIEW_URL, params))
    expect(client.get).toHaveBeenCalledTimes(1)

    await waitRequest(service.get(VIEW_URL, { ...params, noCache: true }))
    expect(client.get).toHaveBeenCalledTimes(2)

    await service.get(VIEW_URL, params)
    expect(client.get).toHaveBeenCalledTimes(2)
  })

  it('非白名单接口不缓存也不延时', async () => {
    const client = makeClient(async () => ok({ nav: true }))
    const service = new RequestService(client, DEFAULT_POLICIES)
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
    const service = new RequestService(client, DEFAULT_POLICIES)
    const params = { searchParams: { bvid: 'BVclear' } }
    const oldRequest = service.get(VIEW_URL, params)

    service.clear()
    pending.resolve(ok({ stale: true }))
    await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS)
    await oldRequest

    const nextPending = deferred<BiliResponseType>()
    client.get.mockReturnValueOnce(nextPending.promise)
    const freshRequest = service.get(VIEW_URL, params)
    expect(client.get).toHaveBeenCalledTimes(2)
    nextPending.resolve(ok({ fresh: true }))
    await vi.advanceTimersByTimeAsync(MIN_REQUEST_DURATION_MS)
    expect(await freshRequest).toEqual(ok({ fresh: true }))
  })

  it('cached 通用入口支持业务级缓存与去重', async () => {
    const loader = vi.fn(async () => [80, 112])
    const service = new RequestService(
      makeClient(async () => ok(null)),
      DEFAULT_POLICIES
    )
    const policy = { ttlMs: 10_000 }
    const first = await waitRequest(service.cached('qualities:BV1:1', policy, loader))
    const second = await service.cached('qualities:BV1:1', policy, loader)
    expect(first).toEqual([80, 112])
    expect(second).toBe(first)
    expect(loader).toHaveBeenCalledTimes(1)

    service.clear()
    await waitRequest(service.cached('qualities:BV1:1', policy, loader))
    expect(loader).toHaveBeenCalledTimes(2)
  })
})

describe('RequestService 持久化缓存', () => {
  it('磁盘缓存跨实例命中，且不延时、不再发起网络请求', async () => {
    const { dbPath, cleanup } = tempDbPath()
    try {
      const store1 = new RequestCacheStore(dbPath)
      const client1 = makeClient(async () => ok({ disk: true }))
      const service1 = new RequestService(client1, DEFAULT_POLICIES, store1)
      const params = { searchParams: { bvid: 'BVdisk' } }
      await waitRequest(service1.get(VIEW_URL, params))
      expect(client1.get).toHaveBeenCalledTimes(1)
      store1.close()

      const store2 = new RequestCacheStore(dbPath)
      const client2 = makeClient(async () => {
        throw new Error('不应请求网络')
      })
      const service2 = new RequestService(client2, DEFAULT_POLICIES, store2)
      let settled = false
      const second = service2.get(VIEW_URL, params).then(value => {
        settled = true
        return value
      })
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toBe(true)
      expect(await second).toEqual(ok({ disk: true }))
      expect(client2.get).not.toHaveBeenCalled()
      store2.close()
    } finally {
      cleanup()
    }
  })

  it('clear 同时清空内存与磁盘缓存', async () => {
    const { dbPath, cleanup } = tempDbPath()
    try {
      const store = new RequestCacheStore(dbPath)
      const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
      const service = new RequestService(client, DEFAULT_POLICIES, store)
      const params = { searchParams: { bvid: 'BVclearDisk' } }
      await waitRequest(service.get(VIEW_URL, params))
      expect(store.stats().entries).toBe(1)

      service.clear()
      expect(store.stats().entries).toBe(0)
      await waitRequest(service.get(VIEW_URL, params))
      expect(client.get).toHaveBeenCalledTimes(2)
      store.close()
    } finally {
      cleanup()
    }
  })

  it('noCache 绕过磁盘缓存并回写更新后的结果', async () => {
    const { dbPath, cleanup } = tempDbPath()
    try {
      const store = new RequestCacheStore(dbPath)
      const client = makeClient(async () => ok({ seq: client.get.mock.calls.length }))
      const service = new RequestService(client, DEFAULT_POLICIES, store)
      const params = { searchParams: { bvid: 'BVforceDisk' } }

      await waitRequest(service.get(VIEW_URL, params))
      await waitRequest(service.get(VIEW_URL, { ...params, noCache: true }))
      expect(client.get).toHaveBeenCalledTimes(2)
      const cached = await service.get(VIEW_URL, params)
      expect(cached.data).toEqual({ seq: 2 })
      expect(store.stats().entries).toBe(1)
      store.close()
    } finally {
      cleanup()
    }
  })

  it('cached 通用入口默认只写内存，不写入磁盘', async () => {
    const { dbPath, cleanup } = tempDbPath()
    try {
      const store = new RequestCacheStore(dbPath)
      const service = new RequestService(
        makeClient(async () => ok(null)),
        DEFAULT_POLICIES,
        store
      )
      const loader = vi.fn(async () => [80])
      await waitRequest(service.cached('qualities:BVdisk:1', { ttlMs: 10_000 }, loader))
      expect(store.stats().entries).toBe(0)
      store.close()
    } finally {
      cleanup()
    }
  })
})
