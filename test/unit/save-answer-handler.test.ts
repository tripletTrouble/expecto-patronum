import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, getHeader, readBody, getCookie, getUserSession, findUser, saveAnswer } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  getHeader: vi.fn(),
  readBody: vi.fn(),
  getCookie: vi.fn(),
  getUserSession: vi.fn(),
  findUser: vi.fn(),
  saveAnswer: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, getHeader, readBody, getCookie }))
vi.mock('../../server/utils/prisma', () => ({ prisma: { user: { findUnique: findUser } } }))
vi.mock('../../server/utils/save-answer', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/save-answer')>('../../server/utils/save-answer')
  return { ...actual, saveAnswer }
})

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('getUserSession', getUserSession)
vi.stubGlobal('createError', (input: unknown) => Object.assign(new Error('request failed'), input as object))

beforeEach(() => {
  vi.clearAllMocks()
  getRouterParam.mockImplementation((_event: unknown, name: string) => name === 'code' ? 'abcd2345' : 'question-1')
  getHeader.mockReturnValue(undefined)
  readBody.mockResolvedValue({ response: ['option-1'] })
  getCookie.mockReturnValue('guest-token')
  getUserSession.mockResolvedValue({ user: undefined })
  findUser.mockResolvedValue(null)
  saveAnswer.mockResolvedValue({ savedAt: new Date(), serverTime: new Date() })
})

describe('save answer endpoint', () => {
  it('passes the guest cookie and validated body to the save utility', async () => {
    const handler = (await import('../../server/api/exam/[code]/[questionId].put')).default
    await expect(handler({} as never)).resolves.toEqual(expect.objectContaining({ savedAt: expect.any(Date) }))
    expect(saveAnswer).toHaveBeenCalledWith(expect.objectContaining({ code: 'ABCD2345', questionId: 'question-1', response: ['option-1'], cookieToken: 'guest-token' }))
  })

  it('resolves an authenticated student attempt from the session', async () => {
    getUserSession.mockResolvedValue({ user: { id: 'student-1' } })
    findUser.mockResolvedValue({ id: 'student-1', role: 'STUDENT' })
    const handler = (await import('../../server/api/exam/[code]/[questionId].put')).default
    await handler({} as never)
    expect(saveAnswer).toHaveBeenCalledWith(expect.objectContaining({ studentId: 'student-1' }))
  })

  it('rejects an oversized request before saving', async () => {
    getHeader.mockReturnValue('16385')
    const handler = (await import('../../server/api/exam/[code]/[questionId].put')).default
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 413 })
    expect(saveAnswer).not.toHaveBeenCalled()
  })
})
