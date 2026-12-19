import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, getCookie, setHeader, getUserSession, findUser, getAttempt } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  getCookie: vi.fn(),
  setHeader: vi.fn(),
  getUserSession: vi.fn(),
  findUser: vi.fn(),
  getAttempt: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, getCookie, setHeader }))
vi.mock('../../server/utils/get-attempt', () => ({
  getAttempt,
  GetAttemptError: class GetAttemptError extends Error {
    code: string

    constructor(code: string, message: string) {
      super(message)
      this.code = code
    }
  },
}))
vi.mock('../../server/utils/prisma', () => ({ prisma: { user: { findUnique: findUser } } }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
  vi.stubGlobal('createError', (error: unknown) => error)
  vi.stubGlobal('getUserSession', getUserSession)
  getRouterParam.mockReturnValue('abcd2345')
  getCookie.mockReturnValue(undefined)
  getUserSession.mockResolvedValue({ user: undefined })
  findUser.mockResolvedValue(null)
  getAttempt.mockResolvedValue({ status: 'IN_PROGRESS', deadlineAt: new Date(), serverTime: new Date(), questions: { version: 1, questions: [] }, answers: [] })
})

describe('get attempt endpoint', () => {
  it('sets no-store and resolves an approved student by account', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT', status: 'APPROVED' })
    getCookie.mockReturnValue('guest-cookie')
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await expect(handler({} as never)).resolves.toMatchObject({ status: 'IN_PROGRESS' })

    expect(setHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'no-store')
    expect(getAttempt).toHaveBeenCalledWith({ code: 'ABCD2345', studentId: 'student-1', cookieToken: 'guest-cookie' })
  })

  it('resolves an anonymous request by the guest cookie', async () => {
    getCookie.mockReturnValue('guest-cookie')
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await handler({} as never)

    expect(getAttempt).toHaveBeenCalledWith({ code: 'ABCD2345', studentId: undefined, cookieToken: 'guest-cookie' })
  })

  it('does not fall back to a guest cookie for a pending student', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT', status: 'PENDING' })
    getCookie.mockReturnValue('guest-cookie')
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await handler({} as never)

    expect(getAttempt).toHaveBeenCalledWith({ code: 'ABCD2345', studentId: 'student-1', cookieToken: 'guest-cookie' })
  })

  it('maps no attempt to 404', async () => {
    const { GetAttemptError } = await import('../../server/utils/get-attempt')
    getAttempt.mockRejectedValue(new GetAttemptError('NOT_FOUND', 'missing'))
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('rejects malformed codes before looking up the attempt', async () => {
    getRouterParam.mockReturnValue('invalid')
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404 })
    expect(getAttempt).not.toHaveBeenCalled()
  })

  it('serializes no answer-key fields or values in an in-progress response', async () => {
    getAttempt.mockResolvedValue({
      status: 'IN_PROGRESS', deadlineAt: new Date(), serverTime: new Date(),
      questions: { version: 1, questions: [{ id: 'q1', type: 'MATCHING', body: 'Question', options: [{ id: 'left', text: 'Left', side: 'LEFT' }] }] },
      answers: [{ questionId: 'q1', response: { selectedOptionId: 'known-answer-value' } }],
    })
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    const result = await handler({} as never)
    const serialized = JSON.stringify(result)

    expect(serialized).not.toContain('isCorrect')
    expect(serialized).not.toContain('matchKey')
    expect(serialized).not.toContain('known-correct-answer-value')
    expect(serialized).toContain('known-answer-value')
  })

  it('returns finished attempt data without question content', async () => {
    getAttempt.mockResolvedValue({ status: 'EXPIRED', participantName: 'Budi', score: 4, maxScore: 5, percentage: 80 })
    const handler = (await import('../../server/api/exam/[code]/attempt.get')).default

    await expect(handler({} as never)).resolves.toEqual({ status: 'EXPIRED', participantName: 'Budi', score: 4, maxScore: 5, percentage: 80 })
  })
})
