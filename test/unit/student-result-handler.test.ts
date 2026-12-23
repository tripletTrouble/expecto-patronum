import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRouterParam, setHeader, requireRole, getStudentExamResult } = vi.hoisted(() => ({
  getRouterParam: vi.fn(),
  setHeader: vi.fn(),
  requireRole: vi.fn(),
  getStudentExamResult: vi.fn(),
}))

vi.mock('h3', () => ({ getRouterParam, setHeader }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/student-results', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/student-results')>('../../server/utils/student-results')
  return { ...actual, getStudentExamResult }
})

describe('student exam result endpoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    getRouterParam.mockReturnValue('ckz5h0p8x0000s0m4b3q7r2k2')
    setHeader.mockImplementation(() => undefined)
    requireRole.mockResolvedValue({ id: 'student-1', role: 'STUDENT', status: 'APPROVED' })
    getStudentExamResult.mockResolvedValue({ exam: { id: 'exam-1', title: 'Ujian' }, result: { id: 'attempt-1' } })
  })

  it('requires an approved student and scopes the result query to that student', async () => {
    const handler = (await import('../../server/api/student/exams/[attemptId].get')).default

    await expect(handler({} as never)).resolves.toEqual({
      exam: { id: 'exam-1', title: 'Ujian' },
      result: { id: 'attempt-1' },
    })

    expect(setHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'no-store')
    expect(requireRole).toHaveBeenCalledWith({}, ['STUDENT'])
    expect(getStudentExamResult).toHaveBeenCalledWith('student-1', 'ckz5h0p8x0000s0m4b3q7r2k2')
  })

  it.each([
    ['anonymous', { statusCode: 401 }],
    ['teacher', { statusCode: 403 }],
  ])('does not query a result for an unauthorized user (%s)', async (_actor, error) => {
    requireRole.mockRejectedValue(error)
    const handler = (await import('../../server/api/student/exams/[attemptId].get')).default

    await expect(handler({} as never)).rejects.toMatchObject(error)
    expect(getStudentExamResult).not.toHaveBeenCalled()
  })

  it('rejects an invalid attempt ID before querying the result', async () => {
    getRouterParam.mockReturnValue('invalid-id')
    const handler = (await import('../../server/api/student/exams/[attemptId].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(getStudentExamResult).not.toHaveBeenCalled()
  })

  it('maps an attempt owned by another student or an unfinished attempt to 404', async () => {
    const { StudentResultError } = await import('../../server/utils/student-results')
    getStudentExamResult.mockRejectedValue(new StudentResultError('NOT_FOUND', 'Hasil ujian tidak ditemukan'))
    const handler = (await import('../../server/api/student/exams/[attemptId].get')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 404 })
  })
})
