import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, setHeader, enforceRateLimit, getPublicExamInfo } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  setHeader: vi.fn(),
  enforceRateLimit: vi.fn(),
  getPublicExamInfo: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, setHeader }))
vi.mock('../../server/utils/rate-limit', () => ({
  enforceRateLimit,
  RateLimitExceededError: class RateLimitExceededError extends Error {},
  RateLimitUnavailableError: class RateLimitUnavailableError extends Error {},
}))
vi.mock('../../server/utils/public-exams', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/public-exams')>('../../server/utils/public-exams')
  return { ...actual, getPublicExamInfo }
})

describe('public exam endpoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    getRouterParam.mockReturnValue('abcd2345')
    getPublicExamInfo.mockResolvedValue({ title: 'Ujian', description: 'Deskripsi', duration: 60, questionCount: 3, access: 'BOTH' })
  })

  it('returns only public information for a published exam and normalizes lower-case codes', async () => {
    const handler = (await import('../../server/api/exam/[code].get')).default
    const result = await handler({} as never)

    expect(setHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'no-store')
    expect(enforceRateLimit).toHaveBeenCalledWith({}, 'publicExamInfo', 'ABCD2345')
    expect(getPublicExamInfo).toHaveBeenCalledWith('ABCD2345')
    expect(result).toEqual({ title: 'Ujian', description: 'Deskripsi', duration: 60, questionCount: 3, access: 'BOTH' })
    expect(result).not.toHaveProperty('questions')
  })

  it('returns 404 without querying or rate limiting invalid codes', async () => {
    getRouterParam.mockReturnValue('invalid')
    const handler = (await import('../../server/api/exam/[code].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404 })
    expect(enforceRateLimit).not.toHaveBeenCalled()
    expect(getPublicExamInfo).not.toHaveBeenCalled()
  })

  it('maps an unknown or unpublished exam to 404', async () => {
    getPublicExamInfo.mockResolvedValue(null)
    const handler = (await import('../../server/api/exam/[code].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404, message: 'Ujian tidak ditemukan' })
  })

  it('maps rate-limit exhaustion to an Indonesian 429 response', async () => {
    const { RateLimitExceededError } = await import('../../server/utils/rate-limit')
    enforceRateLimit.mockRejectedValue(new RateLimitExceededError())
    const handler = (await import('../../server/api/exam/[code].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 429, message: expect.stringContaining('Terlalu banyak') })
    expect(getPublicExamInfo).not.toHaveBeenCalled()
  })
})
