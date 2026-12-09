import { beforeEach, describe, expect, it, vi } from 'vitest'

import { deleteTeacherExam, getTeacherExam, listTeacherExams, TeacherExamError, updateTeacherExam } from '../../server/utils/teacher-exams'

const { findMany, findFirst, count, update, deleteExam, transaction } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
  deleteExam: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findMany, findFirst, count, update, delete: deleteExam },
    $transaction: transaction,
  },
}))

const body = {
  title: 'Ujian Matematika',
  description: 'Bab aljabar',
  durationMin: 60,
  access: 'BOTH' as const,
  shuffleQuestions: true,
  shuffleOptions: false,
}

describe('teacher exams', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    transaction.mockImplementation(async (operations: Promise<unknown>[]) => Promise.all(operations))
  })

  it('lists only the teacher exams with pagination and question counts', async () => {
    findMany.mockResolvedValue([{ id: 'exam-1', title: 'Ujian', _count: { questions: 4 } }])
    count.mockResolvedValue(1)

    await expect(listTeacherExams('teacher-1', { page: 2, pageSize: 10 })).resolves.toEqual({
      data: [{ id: 'exam-1', title: 'Ujian', questionCount: 4 }],
      pagination: { page: 2, pageSize: 10, total: 1, totalPages: 1 },
    })
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { teacherId: 'teacher-1' }, skip: 10, take: 10 }))
    expect(count).toHaveBeenCalledWith({ where: { teacherId: 'teacher-1' } })
  })

  it('hides another teacher exam as not found', async () => {
    findFirst.mockResolvedValue(null)
    await expect(getTeacherExam('teacher-1', 'exam-2')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('rejects updates to published exams without updating settings', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'PUBLISHED' })
    await expect(updateTeacherExam('teacher-1', 'exam-1', body)).rejects.toMatchObject({ code: 'PUBLISHED' })
    expect(update).not.toHaveBeenCalled()
  })

  it('updates only the explicitly allowed settings', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'DRAFT' })
    update.mockResolvedValue({ id: 'exam-1', ...body })
    await updateTeacherExam('teacher-1', 'exam-1', body)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'exam-1' }, data: body }))
  })

  it('rejects deletion after an exam has been published', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', firstPublishedAt: new Date() })
    await expect(deleteTeacherExam('teacher-1', 'exam-1')).rejects.toMatchObject({ code: 'PUBLISHED' })
    expect(deleteExam).not.toHaveBeenCalled()
  })

  it('deletes an exam that has never been published', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', firstPublishedAt: null })
    await expect(deleteTeacherExam('teacher-1', 'exam-1')).resolves.toBeUndefined()
    expect(deleteExam).toHaveBeenCalledWith({ where: { id: 'exam-1' } })
  })

  it('exposes the typed domain error', () => {
    expect(new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')).toBeInstanceOf(Error)
  })
})
