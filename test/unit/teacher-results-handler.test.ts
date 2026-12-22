import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  getQuery,
  getRouterParam,
  setHeader,
  requireRole,
  listTeacherExamResults,
  getTeacherExamResult,
  exportTeacherExamResults,
} = vi.hoisted(() => ({
  getQuery: vi.fn(),
  getRouterParam: vi.fn(),
  setHeader: vi.fn(),
  requireRole: vi.fn(),
  listTeacherExamResults: vi.fn(),
  getTeacherExamResult: vi.fn(),
  exportTeacherExamResults: vi.fn(),
}))

vi.mock('h3', () => ({ getQuery, getRouterParam, setHeader }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/teacher-results', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/teacher-results')>('../../server/utils/teacher-results')
  return { ...actual, listTeacherExamResults, getTeacherExamResult, exportTeacherExamResults }
})

const examId = 'ckz5h0p8x0000s0m4b3q7r2k1'
const attemptId = 'ckz5h0p8x0000s0m4b3q7r2k2'

describe('teacher result endpoints', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    getRouterParam.mockImplementation((_event: unknown, name: string) => name === 'attemptId' ? attemptId : examId)
    getQuery.mockReturnValue({})
    requireRole.mockResolvedValue({ id: 'teacher-1', role: 'TEACHER', status: 'APPROVED' })
    listTeacherExamResults.mockResolvedValue({ data: [], pagination: {} })
    getTeacherExamResult.mockResolvedValue({ exam: { id: examId }, result: { id: attemptId } })
    exportTeacherExamResults.mockResolvedValue({ csv: 'csv' })
  })

  it.each([
    ['anonymous', { statusCode: 401 }],
    ['pending teacher', { statusCode: 403 }],
    ['student', { statusCode: 403 }],
  ])('requires an approved teacher for every endpoint (%s)', async (_actor, error) => {
    requireRole.mockRejectedValue(error)
    const handlers = await Promise.all([
      import('../../server/api/teacher/exams/[id]/results.get'),
      import('../../server/api/teacher/exams/[id]/results/[attemptId].get'),
      import('../../server/api/teacher/exams/[id]/results/export.get'),
    ])
    for (const module of handlers) await expect(module.default({} as never)).rejects.toMatchObject(error)
    expect(listTeacherExamResults).not.toHaveBeenCalled()
    expect(getTeacherExamResult).not.toHaveBeenCalled()
    expect(exportTeacherExamResults).not.toHaveBeenCalled()
  })

  it('passes the authenticated teacher and validated identifiers to each operation', async () => {
    const listHandler = (await import('../../server/api/teacher/exams/[id]/results.get')).default
    const detailHandler = (await import('../../server/api/teacher/exams/[id]/results/[attemptId].get')).default
    const exportHandler = (await import('../../server/api/teacher/exams/[id]/results/export.get')).default

    await listHandler({} as never)
    await detailHandler({} as never)
    await exportHandler({} as never)

    expect(listTeacherExamResults).toHaveBeenCalledWith('teacher-1', examId, { page: 1, pageSize: 20 })
    expect(getTeacherExamResult).toHaveBeenCalledWith('teacher-1', examId, attemptId)
    expect(exportTeacherExamResults).toHaveBeenCalledWith('teacher-1', examId)
    expect(setHeader).toHaveBeenCalledWith(expect.anything(), 'Content-Type', 'text/csv; charset=utf-8')
  })

  it('rejects malformed route and query values before querying results', async () => {
    const listHandler = (await import('../../server/api/teacher/exams/[id]/results.get')).default
    getRouterParam.mockReturnValue('invalid-id')
    await expect(listHandler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(listTeacherExamResults).not.toHaveBeenCalled()

    getRouterParam.mockReturnValue(examId)
    getQuery.mockReturnValue({ page: '0' })
    await expect(listHandler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(listTeacherExamResults).not.toHaveBeenCalled()
  })
})
