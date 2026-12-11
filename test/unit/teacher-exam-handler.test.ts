import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TeacherExamError } from '../../server/utils/teacher-exams'

const {
  getQuery,
  getRouterParam,
  readBody,
  requireRole,
  listTeacherExams,
  createTeacherExam,
  getTeacherExam,
  updateTeacherExam,
  deleteTeacherExam,
  setTeacherExamQuestions,
  publishTeacherExam,
  unpublishTeacherExam,
} = vi.hoisted(() => ({
  getQuery: vi.fn(),
  getRouterParam: vi.fn(),
  readBody: vi.fn(),
  requireRole: vi.fn(),
  listTeacherExams: vi.fn(),
  createTeacherExam: vi.fn(),
  getTeacherExam: vi.fn(),
  updateTeacherExam: vi.fn(),
  deleteTeacherExam: vi.fn(),
  setTeacherExamQuestions: vi.fn(),
  publishTeacherExam: vi.fn(),
  unpublishTeacherExam: vi.fn(),
}))

vi.mock('h3', () => ({ getQuery, getRouterParam, readBody }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/teacher-exams', async () => {
  const actual = await vi.importActual<typeof import('../../server/utils/teacher-exams')>('../../server/utils/teacher-exams')
  return { ...actual, listTeacherExams, createTeacherExam, getTeacherExam, updateTeacherExam, deleteTeacherExam, setTeacherExamQuestions, publishTeacherExam, unpublishTeacherExam }
})

const examId = 'ckz5h0p8x0000s0m4b3q7r2k1'
const body = { title: 'Ujian', durationMin: 60, access: 'BOTH', shuffleQuestions: false, shuffleOptions: false }

describe('teacher exam endpoints', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    getQuery.mockReturnValue({})
    getRouterParam.mockReturnValue(examId)
    readBody.mockResolvedValue(body)
    requireRole.mockResolvedValue({ id: 'teacher-1', role: 'TEACHER', status: 'APPROVED' })
  })

  it.each([
    ['anonymous', { statusCode: 401 }],
    ['pending teacher', { statusCode: 403 }],
    ['rejected teacher', { statusCode: 403 }],
    ['student', { statusCode: 403 }],
  ])('does not access exams for a %s request', async (_actor, error) => {
    requireRole.mockRejectedValue(error)
    const handler = (await import('../../server/api/teacher/exams/index.get')).default
    await expect(handler({} as never)).rejects.toMatchObject(error)
    expect(listTeacherExams).not.toHaveBeenCalled()
  })

  it('passes the authenticated teacher to every operation', async () => {
    listTeacherExams.mockResolvedValue({ data: [], pagination: {} })
    createTeacherExam.mockResolvedValue({ id: examId })
    getTeacherExam.mockResolvedValue({ id: examId })
    updateTeacherExam.mockResolvedValue({ id: examId })
    deleteTeacherExam.mockResolvedValue(undefined)

    await (await import('../../server/api/teacher/exams/index.get')).default({} as never)
    await (await import('../../server/api/teacher/exams/index.post')).default({} as never)
    await (await import('../../server/api/teacher/exams/[id].get')).default({} as never)
    await (await import('../../server/api/teacher/exams/[id].patch')).default({} as never)
    await (await import('../../server/api/teacher/exams/[id].delete')).default({} as never)

    expect(listTeacherExams).toHaveBeenCalledWith('teacher-1', { page: 1, pageSize: 20 })
    expect(createTeacherExam).toHaveBeenCalledWith('teacher-1', body)
    expect(getTeacherExam).toHaveBeenCalledWith('teacher-1', examId)
    expect(updateTeacherExam).toHaveBeenCalledWith('teacher-1', examId, body)
    expect(deleteTeacherExam).toHaveBeenCalledWith('teacher-1', examId)
  })

  it('rejects mass-assignment fields', async () => {
    readBody.mockResolvedValue({ ...body, code: 'SECRET01', status: 'PUBLISHED', teacherId: 'other', firstPublishedAt: new Date() })
    const handler = (await import('../../server/api/teacher/exams/index.post')).default
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(createTeacherExam).not.toHaveBeenCalled()
  })

  it('validates IDs and maps lifecycle conflicts', async () => {
    getRouterParam.mockReturnValue('not-a-cuid')
    const getHandler = (await import('../../server/api/teacher/exams/[id].get')).default
    await expect(getHandler({} as never)).rejects.toMatchObject({ statusCode: 400 })

    getRouterParam.mockReturnValue(examId)
    updateTeacherExam.mockRejectedValue(new TeacherExamError('PUBLISHED', 'Tidak dapat diubah'))
    const updateHandler = (await import('../../server/api/teacher/exams/[id].patch')).default
    await expect(updateHandler({} as never)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('requires a teacher and validates the full question list endpoint', async () => {
    setTeacherExamQuestions.mockResolvedValue({ questions: [], totalScore: 0 })
    const handler = (await import('../../server/api/teacher/exams/[id]/questions.put')).default
    readBody.mockResolvedValue([examId])
    await handler({} as never)
    expect(setTeacherExamQuestions).toHaveBeenCalledWith('teacher-1', examId, [examId])

    readBody.mockResolvedValue({ questionIds: [examId] })
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('requires a teacher and validates publication lifecycle endpoints', async () => {
    publishTeacherExam.mockResolvedValue({ id: examId, status: 'PUBLISHED' })
    unpublishTeacherExam.mockResolvedValue({ id: examId, status: 'DRAFT' })
    await (await import('../../server/api/teacher/exams/[id]/publish.post')).default({} as never)
    await (await import('../../server/api/teacher/exams/[id]/unpublish.post')).default({} as never)
    expect(publishTeacherExam).toHaveBeenCalledWith('teacher-1', examId)
    expect(unpublishTeacherExam).toHaveBeenCalledWith('teacher-1', examId)

    publishTeacherExam.mockRejectedValue(new TeacherExamError('INVALID_FOR_PUBLICATION', JSON.stringify([{ message: 'Ujian harus memiliki setidaknya satu soal' }])))
    const publishHandler = (await import('../../server/api/teacher/exams/[id]/publish.post')).default
    await expect(publishHandler({} as never)).rejects.toMatchObject({ statusCode: 409, data: { problems: [{ message: 'Ujian harus memiliki setidaknya satu soal' }] } })
  })
})
