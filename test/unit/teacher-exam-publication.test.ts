import { beforeEach, describe, expect, it, vi } from 'vitest'

import { publishTeacherExam, unpublishTeacherExam } from '../../server/utils/teacher-exams'

const { findFirst, update } = vi.hoisted(() => ({ findFirst: vi.fn(), update: vi.fn() }))

vi.mock('../../server/utils/prisma', () => ({ prisma: { exam: { findFirst, update } } }))

describe('teacher exam publication', () => {
  beforeEach(() => vi.clearAllMocks())

  it('publishes a complete exam and preserves the first publication timestamp', async () => {
    const firstPublishedAt = new Date('2026-01-01T00:00:00.000Z')
    findFirst.mockResolvedValue({ status: 'DRAFT', durationMin: 60, firstPublishedAt, questions: [{ questionId: 'q1', question: { id: 'q1', teacherId: 'teacher-1', deletedAt: null } }] })
    update.mockResolvedValue({ id: 'exam-1', status: 'PUBLISHED', firstPublishedAt })
    await expect(publishTeacherExam('teacher-1', 'exam-1')).resolves.toEqual({ id: 'exam-1', status: 'PUBLISHED', firstPublishedAt })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PUBLISHED' } }))
  })

  it('reports missing questions and does not update an incomplete exam', async () => {
    findFirst.mockResolvedValue({ status: 'DRAFT', durationMin: 0, firstPublishedAt: null, questions: [] })
    await expect(publishTeacherExam('teacher-1', 'exam-1')).rejects.toMatchObject({ code: 'INVALID_FOR_PUBLICATION' })
    expect(update).not.toHaveBeenCalled()
  })

  it('unpublishes without clearing firstPublishedAt', async () => {
    const firstPublishedAt = new Date('2026-01-01T00:00:00.000Z')
    findFirst.mockResolvedValue({ id: 'exam-1' })
    update.mockResolvedValue({ id: 'exam-1', status: 'DRAFT', firstPublishedAt })
    await unpublishTeacherExam('teacher-1', 'exam-1')
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'DRAFT' } }))
  })
})
