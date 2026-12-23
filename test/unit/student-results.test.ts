import { beforeEach, describe, expect, it, vi } from 'vitest'

const { findFirst, finalizeAttempt } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  finalizeAttempt: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({ prisma: { attempt: { findFirst } } }))
vi.mock('../../server/utils/finalize-attempt', () => ({
  finalizeAttempt,
  FINALIZE_GRACE_MS: 5_000,
  FinalizeAttemptError: class FinalizeAttemptError extends Error {},
}))

describe('student exam result queries', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    findFirst.mockResolvedValue(null)
    finalizeAttempt.mockResolvedValue({ status: 'EXPIRED', score: 0, maxScore: 0, percentage: 0 })
  })

  it('filters the attempt by both the authenticated student and finalized status', async () => {
    const { getStudentExamResult } = await import('../../server/utils/student-results')

    await expect(getStudentExamResult('student-1', 'attempt-1')).rejects.toMatchObject({ code: 'NOT_FOUND' })

    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: 'attempt-1',
        userId: 'student-1',
        status: { in: ['SUBMITTED', 'EXPIRED'] },
      },
      select: expect.objectContaining({
        id: true,
        snapshot: true,
        answers: expect.any(Object),
        exam: expect.objectContaining({ select: { id: true, title: true } }),
      }),
    }))
  })

  it('does not expose an in-progress attempt during the expiry grace period', async () => {
    const now = new Date('2026-06-01T11:00:04.000Z')
    findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        deadlineAt: new Date('2026-06-01T11:00:00.000Z'),
        exam: { code: 'GEO2026' },
      })

    const { getStudentExamResult } = await import('../../server/utils/student-results')

    await expect(getStudentExamResult('student-1', 'attempt-1', now)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(finalizeAttempt).not.toHaveBeenCalled()
  })

  it('finalizes an overdue attempt before returning its detail', async () => {
    const now = new Date('2026-06-01T11:00:06.000Z')
    const finalizedAttempt = {
      id: 'attempt-1',
      status: 'EXPIRED',
      guestName: null,
      startedAt: new Date('2026-06-01T10:00:00.000Z'),
      deadlineAt: new Date('2026-06-01T11:00:00.000Z'),
      submittedAt: null,
      score: 1,
      maxScore: 1,
      snapshot: {
        version: 1,
        questions: [{
          id: 'question-1',
          type: 'SINGLE',
          body: '<p>Ibukota Indonesia?</p>',
          bodyText: 'Ibukota Indonesia?',
          explanation: null,
          points: 1,
          options: [
            { id: 'option-jakarta', text: '<p>Jakarta</p>', isCorrect: true, side: null, matchKey: null },
          ],
        }],
      },
      user: { name: 'Sinta' },
      answers: [{ questionId: 'question-1', response: ['option-jakarta'], score: 1 }],
      exam: { id: 'exam-1', title: 'Ujian Geografi' },
    }
    findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        deadlineAt: new Date('2026-06-01T11:00:00.000Z'),
        exam: { code: 'GEO2026' },
      })
      .mockResolvedValueOnce(finalizedAttempt)

    const { getStudentExamResult } = await import('../../server/utils/student-results')
    const result = await getStudentExamResult('student-1', 'attempt-1', now)

    expect(finalizeAttempt).toHaveBeenCalledWith({
      code: 'GEO2026',
      studentId: 'student-1',
      reason: 'expired',
      now,
    })
    expect(result).toMatchObject({
      exam: { id: 'exam-1', title: 'Ujian Geografi' },
      result: { id: 'attempt-1', status: 'EXPIRED' },
    })
  })

  it('returns the result detail built from the attempt snapshot', async () => {
    findFirst.mockResolvedValue({
      id: 'attempt-1',
      status: 'SUBMITTED',
      guestName: null,
      startedAt: new Date('2026-06-01T10:00:00.000Z'),
      deadlineAt: new Date('2026-06-01T11:00:00.000Z'),
      submittedAt: new Date('2026-06-01T10:30:00.000Z'),
      score: 1,
      maxScore: 1,
      snapshot: {
        version: 1,
        questions: [{
          id: 'question-1',
          type: 'SINGLE',
          body: '<p>Ibukota Indonesia?</p>',
          bodyText: 'Ibukota Indonesia?',
          explanation: null,
          points: 1,
          options: [
            { id: 'option-jakarta', text: '<p>Jakarta</p>', isCorrect: true, side: null, matchKey: null },
            { id: 'option-bandung', text: '<p>Bandung</p>', isCorrect: false, side: null, matchKey: null },
          ],
        }],
      },
      user: { name: 'Sinta' },
      answers: [{ questionId: 'question-1', response: ['option-jakarta'], score: 1 }],
      exam: { id: 'exam-1', title: 'Ujian Geografi' },
    })

    const { getStudentExamResult } = await import('../../server/utils/student-results')
    const result = await getStudentExamResult('student-1', 'attempt-1')

    expect(result).toMatchObject({
      exam: { id: 'exam-1', title: 'Ujian Geografi' },
      result: {
        id: 'attempt-1',
        participantName: 'Sinta',
        questions: [{
          questionId: 'question-1',
          studentAnswer: ['<p>Jakarta</p>'],
          answerKey: ['<p>Jakarta</p>'],
        }],
      },
    })
  })
})
