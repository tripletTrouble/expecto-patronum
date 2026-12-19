import { createHash } from 'node:crypto'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getAttempt } from '../../server/utils/get-attempt'

const { findFirstExam, findUniqueAttempt, findFirstAttempt, finalizeExpired } = vi.hoisted(() => ({
  findFirstExam: vi.fn(),
  findUniqueAttempt: vi.fn(),
  findFirstAttempt: vi.fn(),
  finalizeExpired: vi.fn(),
}))

vi.mock('../../server/utils/finalize-attempt', () => ({ finalizeAttempt: finalizeExpired, FINALIZE_GRACE_MS: 5_000 }))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findFirst: findFirstExam },
    attempt: { findUnique: findUniqueAttempt, findFirst: findFirstAttempt },
  },
}))

const now = new Date('2026-12-15T10:00:00.000Z')

function snapshot() {
  return {
    version: 1,
    questions: [{
      id: 'question-1', type: 'SINGLE' as const, body: '<p>Question</p>', bodyText: 'Question', explanation: 'secret explanation', points: 1,
      options: [
        { id: 'option-1', text: 'Correct answer', isCorrect: true, side: null, matchKey: 'secret-match' },
        { id: 'option-2', text: 'Wrong answer', isCorrect: false, side: null, matchKey: null },
      ],
    }],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  findFirstExam.mockResolvedValue({ id: 'exam-1' })
  findUniqueAttempt.mockResolvedValue(null)
  findFirstAttempt.mockResolvedValue(null)
  finalizeExpired.mockResolvedValue({ status: 'EXPIRED', score: 0, maxScore: 1, percentage: 0 })
})

describe('getAttempt', () => {
  it('loads an account attempt and returns safe questions and saved answers', async () => {
    findUniqueAttempt.mockResolvedValue({
      status: 'IN_PROGRESS', deadlineAt: new Date('2026-12-15T11:00:00.000Z'), snapshot: snapshot(),
      answers: [{ questionId: 'question-1', response: { selectedOptionId: 'option-1' } }],
    })

    const result = await getAttempt({ code: 'abcd2345', studentId: 'student-1', now })

    expect(findUniqueAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { examId_userId: { examId: 'exam-1', userId: 'student-1' } } }))
    expect(result).toEqual({
      status: 'IN_PROGRESS', deadlineAt: new Date('2026-12-15T11:00:00.000Z'), serverTime: now,
      questions: { version: 1, questions: [{ id: 'question-1', type: 'SINGLE', body: '<p>Question</p>', options: [{ id: 'option-1', text: 'Correct answer' }, { id: 'option-2', text: 'Wrong answer' }] }] },
      answers: [{ questionId: 'question-1', response: { selectedOptionId: 'option-1' } }],
    })
  })

  it('loads a guest attempt using a hash scoped to the requested exam', async () => {
    findFirstAttempt.mockResolvedValue({ status: 'IN_PROGRESS', deadlineAt: now, snapshot: snapshot(), answers: [] })

    await getAttempt({ code: 'abcd2345', cookieToken: 'guest-token', now })

    expect(findFirstAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { examId: 'exam-1', tokenHash: createHash('sha256').update('guest-token').digest('hex') } }))
  })

  it('does not fall back to a guest attempt for an authenticated student', async () => {
    findFirstAttempt.mockResolvedValue({ status: 'IN_PROGRESS', deadlineAt: now, snapshot: snapshot(), answers: [] })

    await expect(getAttempt({ code: 'abcd2345', studentId: 'student-1', cookieToken: 'guest-token', now })).rejects.toMatchObject({ code: 'NOT_FOUND' })

    expect(findUniqueAttempt).toHaveBeenCalled()
    expect(findFirstAttempt).not.toHaveBeenCalled()
  })

  it('does not find a token belonging to another exam', async () => {
    findFirstAttempt.mockResolvedValue(null)

    await expect(getAttempt({ code: 'abcd2345', cookieToken: 'other-exam-token', now })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(findFirstAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { examId: 'exam-1', tokenHash: expect.any(String) } }))
  })

  it('returns 404 domain error when no attempt exists', async () => {
    await expect(getAttempt({ code: 'abcd2345', studentId: 'student-1', now })).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('returns only score data for finished attempts', async () => {
    findUniqueAttempt.mockResolvedValue({ status: 'SUBMITTED', score: 8, maxScore: 10, guestName: 'Rani', user: null })

    await expect(getAttempt({ code: 'abcd2345', studentId: 'student-1', now })).resolves.toEqual({
      status: 'SUBMITTED', participantName: 'Rani', score: 8, maxScore: 10, percentage: 80,
    })
  })

  it('returns null percentage when a finished attempt has no score maximum', async () => {
    findUniqueAttempt.mockResolvedValue({ status: 'EXPIRED', score: null, maxScore: null, guestName: null, user: { name: 'Sinta' } })

    await expect(getAttempt({ code: 'abcd2345', studentId: 'student-1', now })).resolves.toEqual({
      status: 'EXPIRED', participantName: 'Sinta', score: null, maxScore: null, percentage: null,
    })
  })
})
