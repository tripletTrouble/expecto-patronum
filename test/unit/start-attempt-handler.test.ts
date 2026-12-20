import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  getRouterParam,
  readBody,
  setCookie,
  getCookie,
  enforceRateLimit,
  startAttempt,
  getUserSession,
  findUser,
} = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  readBody: vi.fn(),
  setCookie: vi.fn(),
  getCookie: vi.fn(),
  enforceRateLimit: vi.fn(),
  startAttempt: vi.fn(),
  getUserSession: vi.fn(),
  findUser: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, readBody, setCookie, getCookie }))
vi.mock('../../server/utils/rate-limit', () => ({
  enforceRateLimit,
  RateLimitExceededError: class RateLimitExceededError extends Error {},
  RateLimitUnavailableError: class RateLimitUnavailableError extends Error {},
}))
vi.mock('../../server/utils/start-attempt', () => {
  class MockStartAttemptError extends Error {
    code: string

    constructor(code: string, message: string) {
      super(message)
      this.code = code
    }
  }

  return {
    guestAttemptBodySchema: {
      optional: () => ({
        safeParse: (value: unknown) => value === undefined
          || (value && typeof value === 'object'
            && typeof (value as { name?: unknown }).name === 'string'
            && Object.keys(value).every(key => key === 'name' || key === 'className' || key === 'number'))
          ? { success: true, data: value }
          : { success: false },
      }),
    },
    guestAttemptCookieName: 'exam_attempt',
    getAttemptCookieToken: getCookie,
    startAttempt,
    StartAttemptError: MockStartAttemptError,
  }
})
vi.mock('../../server/utils/prisma', () => ({ prisma: { user: { findUnique: findUser } } }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  enforceRateLimit.mockResolvedValue(undefined)
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('createError', (error: unknown) => error)
  vi.stubGlobal('getUserSession', getUserSession)
  getRouterParam.mockReturnValue('abcd2345')
  readBody.mockResolvedValue({ name: 'Guest' })
  getCookie.mockReturnValue(undefined)
  getUserSession.mockResolvedValue({ user: undefined })
  findUser.mockResolvedValue(null)
  startAttempt.mockResolvedValue({
    status: 'IN_PROGRESS',
    startedAt: new Date('2026-12-15T10:00:00.000Z'),
    deadlineAt: new Date('2026-12-15T11:00:00.000Z'),
    serverTime: new Date('2026-12-15T10:00:00.000Z'),
    guestToken: 'secret-token',
  })
})

describe('start attempt endpoint', () => {
  it('normalizes the code, uses the guest body, and sets a secure exam-scoped cookie', async () => {
    const handler = (await import('../../server/api/exam/[code].post')).default
    const result = await handler({} as never)

    expect(enforceRateLimit).toHaveBeenCalledWith({}, 'attemptStart', 'ABCD2345')
    expect(startAttempt).toHaveBeenCalledWith(expect.objectContaining({ code: 'ABCD2345', guest: { name: 'Guest' } }))
    expect(setCookie).toHaveBeenCalledWith({}, 'exam_attempt', 'secret-token', expect.objectContaining({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/api/exam/ABCD2345',
      expires: new Date('2026-12-15T11:00:00.000Z'),
    }))
    expect(result).toEqual({
      status: 'IN_PROGRESS',
      startedAt: new Date('2026-12-15T10:00:00.000Z'),
      deadlineAt: new Date('2026-12-15T11:00:00.000Z'),
      serverTime: new Date('2026-12-15T10:00:00.000Z'),
    })
    expect(result).not.toHaveProperty('guestToken')
  })

  it('maps rate-limit exhaustion to 429', async () => {
    const { RateLimitExceededError } = await import('../../server/utils/rate-limit')
    enforceRateLimit.mockRejectedValue(new RateLimitExceededError())
    const handler = (await import('../../server/api/exam/[code].post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 429 })
    expect(startAttempt).not.toHaveBeenCalled()
  })

  it('returns 401 for an anonymous account-only request', async () => {
    const { StartAttemptError } = await import('../../server/utils/start-attempt')
    startAttempt.mockRejectedValue(new StartAttemptError('UNAUTHORIZED', 'Login diperlukan'))
    const handler = (await import('../../server/api/exam/[code].post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 401, message: 'Login diperlukan' })
  })

  it('rejects malformed bodies for a new attempt', async () => {
    readBody.mockResolvedValue({ name: 'Guest', unexpected: true })
    const { StartAttemptError } = await import('../../server/utils/start-attempt')
    startAttempt.mockRejectedValue(new StartAttemptError('INVALID_GUEST', 'Data peserta tidak valid'))
    const handler = (await import('../../server/api/exam/[code].post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(startAttempt).toHaveBeenCalledWith(expect.objectContaining({ guest: undefined, guestBodyInvalid: true }))
  })

  it('uses an approved student account and does not require guest input', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT', status: 'APPROVED' })
    readBody.mockResolvedValue(undefined)
    startAttempt.mockResolvedValue({ status: 'IN_PROGRESS', startedAt: new Date(), deadlineAt: new Date(), serverTime: new Date() })
    const handler = (await import('../../server/api/exam/[code].post')).default

    await handler({} as never)
    expect(startAttempt).toHaveBeenCalledWith(expect.objectContaining({ user: { id: 'student-1', role: 'STUDENT', status: 'APPROVED' }, guest: undefined }))
    expect(setCookie).not.toHaveBeenCalled()
  })

  it('resumes a valid guest cookie even when the body is malformed', async () => {
    readBody.mockResolvedValue({ name: 'Guest', unexpected: true })
    getCookie.mockReturnValue('valid-cookie')
    startAttempt.mockResolvedValue({
      status: 'IN_PROGRESS',
      startedAt: new Date('2026-12-15T10:00:00.000Z'),
      deadlineAt: new Date('2026-12-15T11:00:00.000Z'),
      serverTime: new Date('2026-12-15T10:00:00.000Z'),
    })
    const handler = (await import('../../server/api/exam/[code].post')).default

    await expect(handler({} as never)).resolves.toMatchObject({ status: 'IN_PROGRESS' })
    expect(startAttempt).toHaveBeenCalledWith(expect.objectContaining({ cookieToken: 'valid-cookie', guest: undefined, guestBodyInvalid: true }))
  })

  it('passes guest input for an approved student on a guest-only exam', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Guest Student' })
    startAttempt.mockResolvedValue({ status: 'IN_PROGRESS', startedAt: new Date(), deadlineAt: new Date(), serverTime: new Date(), guestToken: 'token' })
    const handler = (await import('../../server/api/exam/[code].post')).default

    await handler({} as never)
    expect(startAttempt).toHaveBeenCalledWith(expect.objectContaining({ guest: { name: 'Guest Student' } }))
  })

  it('maps a submitted guest cookie to a conflict', async () => {
    const { StartAttemptError } = await import('../../server/utils/start-attempt')
    startAttempt.mockRejectedValue(new StartAttemptError('GUEST_FINISHED', 'Ujian ini sudah selesai'))
    const handler = (await import('../../server/api/exam/[code].post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 409 })
  })
})
