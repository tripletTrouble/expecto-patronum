import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, getCookie, readBody, getUserSession, findUser, finalizeAttempt } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  getCookie: vi.fn(),
  readBody: vi.fn(),
  getUserSession: vi.fn(),
  findUser: vi.fn(),
  finalizeAttempt: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, getCookie, readBody }))
vi.mock('../../server/utils/prisma', () => ({ prisma: { user: { findUnique: findUser } } }))
vi.mock('../../server/utils/finalize-attempt', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/finalize-attempt')>('../../server/utils/finalize-attempt')
  return { ...actual, finalizeAttempt }
})

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('getUserSession', getUserSession)
vi.stubGlobal('createError', (input: unknown) => Object.assign(new Error('request failed'), input as object))

beforeEach(() => {
  vi.clearAllMocks()
  getRouterParam.mockReturnValue('abcd2345')
  getCookie.mockReturnValue('guest-token')
  readBody.mockResolvedValue({})
  getUserSession.mockResolvedValue({ user: undefined })
  findUser.mockResolvedValue(null)
  finalizeAttempt.mockResolvedValue({ status: 'SUBMITTED', score: 4, maxScore: 5, percentage: 80 })
})

describe('submit attempt endpoint', () => {
  it('submits the guest attempt with an empty body and returns scores only', async () => {
    const handler = (await import('../../server/api/exam/[code]/submit.post')).default
    await expect(handler({} as never)).resolves.toEqual({ status: 'SUBMITTED', score: 4, maxScore: 5, percentage: 80 })
    expect(finalizeAttempt).toHaveBeenCalledWith({ code: 'ABCD2345', reason: 'submitted', studentId: undefined, cookieToken: 'guest-token' })
  })

  it('resolves the account attempt from a student session', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT' })
    const handler = (await import('../../server/api/exam/[code]/submit.post')).default
    await handler({} as never)
    expect(finalizeAttempt).toHaveBeenCalledWith(expect.objectContaining({ studentId: 'student-1' }))
  })

  it('rejects a non-empty body', async () => {
    readBody.mockResolvedValue({ score: 100 })
    const handler = (await import('../../server/api/exam/[code]/submit.post')).default
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(finalizeAttempt).not.toHaveBeenCalled()
  })

  it('rejects an explicit null body', async () => {
    readBody.mockResolvedValue(null)
    const handler = (await import('../../server/api/exam/[code]/submit.post')).default
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(finalizeAttempt).not.toHaveBeenCalled()
  })

  it('does not expose answer data in the response', async () => {
    const handler = (await import('../../server/api/exam/[code]/submit.post')).default
    const response = await handler({} as never)
    expect(JSON.stringify(response)).not.toContain('isCorrect')
    expect(JSON.stringify(response)).not.toContain('matchKey')
  })
})
