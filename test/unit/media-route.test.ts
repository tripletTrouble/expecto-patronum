import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, get, getPublicUrl, createStorageDriver } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  get: vi.fn(),
  getPublicUrl: vi.fn(),
  createStorageDriver: vi.fn(),
}))

vi.mock('h3', () => ({ setHeader: vi.fn(), getRouterParam, sendRedirect: vi.fn() }))
vi.mock('../../server/utils/storage', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/storage')>('../../server/utils/storage')
  return {
    ...actual,
    createStorageDriver,
    get,
    getPublicUrl,
  }
})

describe('media route', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    vi.stubGlobal('getRouterParam', getRouterParam)
    getRouterParam.mockReturnValue('abcdefghijklmnopqrstuvwxyz123456.webp')
    get.mockResolvedValue(Buffer.from('webp'))
    createStorageDriver.mockReturnValue({ get, getPublicUrl })
    vi.stubEnv('STORAGE_DRIVER', 'local')
  })

  it.each(['../secret.webp', 'not-a-key', 'abcdefghijklmnopqrstuvwxyz123456.svg'])('rejects a non-matching media key: %s', async (key) => {
    getRouterParam.mockReturnValue(key)
    const handler = (await import('../../server/api/media/[key].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404 })
    expect(get).not.toHaveBeenCalled()
  })

  it('serves a valid local media key through the storage driver', async () => {
    const handler = (await import('../../server/api/media/[key].get')).default

    await expect(handler({} as never)).resolves.toEqual(Buffer.from('webp'))
    expect(get).toHaveBeenCalledWith('abcdefghijklmnopqrstuvwxyz123456.webp')
  })
})
