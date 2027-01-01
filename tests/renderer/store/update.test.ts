import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUpdateStore } from '@renderer/store/update'

type Handler = (event: unknown, ...args: unknown[]) => void

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, Handler>()
  const on = vi.fn((channel: string, handler: Handler) => {
    handlers.set(channel, handler)
    return () => {
      handlers.delete(channel)
    }
  })
  return {
    handlers,
    on,
    invoke: vi.fn(),
    toastError: vi.fn(),
    toastInfo: vi.fn()
  }
})

vi.mock('@renderer/ipc', () => ({
  emitter: { invoke: mocks.invoke },
  ipc: { on: mocks.on }
}))

vi.mock('@renderer/utils/toast', () => ({
  toastError: mocks.toastError,
  toastInfo: mocks.toastInfo
}))

vi.mock('electron-log/renderer', () => ({
  default: { error: vi.fn(), info: vi.fn() }
}))

function emit(channel: string, ...args: unknown[]): void {
  const handler = mocks.handlers.get(channel)
  if (!handler) throw new Error(`Missing handler for ${channel}`)
  handler({}, ...args)
}

let store: ReturnType<typeof useUpdateStore> | null = null

beforeEach(() => {
  setActivePinia(createPinia())
  mocks.handlers.clear()
  mocks.on.mockClear()
  mocks.invoke.mockReset()
  mocks.toastError.mockClear()
  mocks.toastInfo.mockClear()
  store = null
})

afterEach(() => {
  store?.destroy()
})

describe('useUpdateStore', () => {
  it('自动检查发现更新后进入 available 状态', async () => {
    mocks.invoke.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '2.5.1' }
    })
    store = useUpdateStore()
    store.init()

    await vi.waitFor(() => {
      expect(store?.phase).toBe('available')
    })
    expect(store.updateVersion).toBe('2.5.1')
    expect(mocks.invoke).toHaveBeenCalledWith('check-for-update')
  })

  it('点击更新后展示下载进度，下载完成后可重启', async () => {
    mocks.invoke.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '2.5.1' }
    })
    store = useUpdateStore()
    store.init()
    await vi.waitFor(() => {
      expect(store?.phase).toBe('available')
    })

    mocks.invoke.mockResolvedValueOnce([])
    await store.startDownload()
    expect(store.phase).toBe('downloading')
    expect(mocks.invoke).toHaveBeenLastCalledWith('download-update')

    emit('update:progress', { percent: 42.6 })
    expect(store.downloadProgress).toBe(42.6)

    emit('update:downloaded')
    expect(store.phase).toBe('ready')
    expect(store.downloadProgress).toBe(100)

    mocks.invoke.mockResolvedValueOnce(undefined)
    await store.restartAndInstall()
    expect(store.restarting).toBe(true)
    expect(mocks.invoke).toHaveBeenLastCalledWith('quit-and-install')
  })

  it('下载失败后回到 available，允许用户重试', async () => {
    mocks.invoke.mockResolvedValueOnce({
      isUpdateAvailable: true,
      updateInfo: { version: '2.5.1' }
    })
    store = useUpdateStore()
    store.init()
    await vi.waitFor(() => {
      expect(store?.phase).toBe('available')
    })

    mocks.invoke.mockRejectedValueOnce(new Error('network'))
    await store.startDownload()
    expect(store.phase).toBe('available')
    expect(store.downloadProgress).toBe(0)
    expect(mocks.toastError).toHaveBeenCalled()
  })

  it('手动检查无更新时提示已是最新版本', async () => {
    mocks.invoke.mockResolvedValueOnce({
      isUpdateAvailable: false,
      updateInfo: { version: '2.4.0' }
    })
    store = useUpdateStore()
    await store.checkUpdates({ manual: true })
    expect(store.phase).toBe('idle')
    expect(mocks.toastInfo).toHaveBeenCalledWith('当前已是最新版本')
  })
})
