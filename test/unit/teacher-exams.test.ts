import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Prisma } from '../../prisma/generated/prisma/client'
import { createTeacherExam, deleteTeacherExam, getTeacherExam, listTeacherExams, TeacherExamError, updateTeacherExam } from '../../server/utils/teacher-exams'

const { findMany, findFirst, count, createExam, update, deleteExam, deleteAttempts, transaction } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  count: vi.fn(),
  createExam: vi.fn(),
  update: vi.fn(),
  deleteExam: vi.fn(),
  deleteAttempts: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findMany, findFirst, count, create: createExam, update, delete: deleteExam },
    attempt: { deleteMany: deleteAttempts },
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
    update.mockResolvedValue(undefined)
    deleteExam.mockResolvedValue(undefined)
    transaction.mockImplementation(async (input: Promise<unknown>[] | ((client: unknown) => unknown)) => {
      if (typeof input === 'function') {
        return input({
          exam: { findFirst, delete: deleteExam },
          attempt: { deleteMany: deleteAttempts },
        })
      }
      return Promise.all(input)
    })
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

  it('returns a teacher exam detail', async () => {
    const detail = { id: 'exam-1', title: 'Ujian', questions: [] }
    findFirst.mockResolvedValue(detail)

    await expect(getTeacherExam('teacher-1', 'exam-1')).resolves.toEqual({
      ...detail,
      questionCount: 0,
      totalScore: 0,
    })
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'exam-1', teacherId: 'teacher-1' } }))
  })

  it('creates an exam for the current teacher', async () => {
    const created = { id: 'exam-1', ...body }
    createExam.mockResolvedValue(created)

    await expect(createTeacherExam('teacher-1', body)).resolves.toBe(created)
    expect(createExam).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ teacherId: 'teacher-1', ...body, code: expect.any(String) }),
    }))
  })

  it('retries exam creation after a code collision', async () => {
    const collision = new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: '7.10.1' })
    createExam.mockRejectedValueOnce(collision).mockResolvedValueOnce({ id: 'exam-1', ...body })

    await expect(createTeacherExam('teacher-1', body)).resolves.toMatchObject({ id: 'exam-1' })
    expect(createExam).toHaveBeenCalledTimes(2)
  })

  it('fails and logs after the collision retry limit', async () => {
    const collision = new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: '7.10.1' })
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    createExam.mockRejectedValue(collision)

    await expect(createTeacherExam('teacher-1', body)).rejects.toMatchObject({ code: 'CODE_UNAVAILABLE' })
    expect(createExam).toHaveBeenCalledTimes(5)
    expect(errorSpy).toHaveBeenCalledWith('exam code generation exhausted after database collisions')

    errorSpy.mockRestore()
  })

  it('rejects updates to published exams without updating settings', async () => {
    update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: '7.10.1' }))
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'PUBLISHED' })
    await expect(updateTeacherExam('teacher-1', 'exam-1', body)).rejects.toMatchObject({ code: 'PUBLISHED' })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'exam-1', teacherId: 'teacher-1', status: 'DRAFT' } }))
  })

  it('updates only the explicitly allowed settings', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'DRAFT' })
    update.mockResolvedValue({ id: 'exam-1', ...body })
    await updateTeacherExam('teacher-1', 'exam-1', body)
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'exam-1', teacherId: 'teacher-1', status: 'DRAFT' }, data: body }))
  })

  it('rejects deletion after an exam has been published', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'PUBLISHED', firstPublishedAt: new Date() })
    await expect(deleteTeacherExam('teacher-1', 'exam-1')).rejects.toMatchObject({ code: 'PUBLISHED' })
    expect(deleteAttempts).not.toHaveBeenCalled()
    expect(deleteExam).not.toHaveBeenCalled()
  })

  it('allows deletion after a previously published exam has been unpublished', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'DRAFT', firstPublishedAt: new Date() })

    await expect(deleteTeacherExam('teacher-1', 'exam-1')).resolves.toBeUndefined()
    expect(deleteAttempts).toHaveBeenCalledWith({ where: { examId: 'exam-1' } })
    expect(deleteExam).toHaveBeenCalledWith({ where: { id: 'exam-1', teacherId: 'teacher-1', status: 'DRAFT' } })
  })

  it('removes attempts before deleting a draft exam', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'DRAFT', firstPublishedAt: null })
    deleteExam.mockImplementation(async () => {
      if (deleteAttempts.mock.calls.length === 0)
        throw new Prisma.PrismaClientKnownRequestError('foreign key', { code: 'P2003', clientVersion: '7.10.1' })
    })

    await expect(deleteTeacherExam('teacher-1', 'exam-1')).resolves.toBeUndefined()
    expect(deleteAttempts).toHaveBeenCalledWith({ where: { examId: 'exam-1' } })
  })

  it('deletes an exam that has never been published', async () => {
    findFirst.mockResolvedValue({ id: 'exam-1', status: 'DRAFT', firstPublishedAt: null })
    await expect(deleteTeacherExam('teacher-1', 'exam-1')).resolves.toBeUndefined()
    expect(deleteAttempts).toHaveBeenCalledWith({ where: { examId: 'exam-1' } })
    expect(deleteExam).toHaveBeenCalledWith({ where: { id: 'exam-1', teacherId: 'teacher-1', status: 'DRAFT' } })
  })

  it('maps a conditional update miss to not found when ownership does not match', async () => {
    update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: '7.10.1' }))
    findFirst.mockResolvedValue(null)

    await expect(updateTeacherExam('teacher-1', 'exam-1', body)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('maps a conditional delete miss to a published conflict', async () => {
    deleteExam.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: '7.10.1' }))
    findFirst
      .mockResolvedValueOnce({ status: 'DRAFT' })
      .mockResolvedValueOnce({ status: 'PUBLISHED', firstPublishedAt: new Date() })

    await expect(deleteTeacherExam('teacher-1', 'exam-1')).rejects.toMatchObject({ code: 'PUBLISHED' })
  })

  it('exposes the typed domain error', () => {
    expect(new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')).toBeInstanceOf(Error)
  })
})
