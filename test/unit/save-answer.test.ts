import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ANSWER_SAVE_GRACE_MS, saveAnswer, SaveAnswerError } from '../../server/utils/save-answer'

const { findFirstExam, findUniqueAttempt, findFirstAttempt, upsertAnswer, deleteAnswers, claimAttempt, transaction, finalizeExpired } = vi.hoisted(() => ({
  findFirstExam: vi.fn(),
  findUniqueAttempt: vi.fn(),
  findFirstAttempt: vi.fn(),
  upsertAnswer: vi.fn(),
  deleteAnswers: vi.fn(),
  claimAttempt: vi.fn(),
  transaction: vi.fn(),
  finalizeExpired: vi.fn(),
}))

vi.mock('../../server/utils/finalize-attempt', () => ({ finalizeAttempt: finalizeExpired, FINALIZE_GRACE_MS: 5_000 }))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findFirst: findFirstExam },
    attempt: { findUnique: findUniqueAttempt, findFirst: findFirstAttempt },
    answer: { upsert: upsertAnswer, deleteMany: deleteAnswers },
    $transaction: transaction,
  },
}))

const now = new Date('2026-12-15T10:00:00.000Z')
const deadlineAt = new Date('2026-12-15T11:00:00.000Z')

function snapshot() {
  return {
    version: 1 as const,
    questions: [
      { id: 'single', type: 'SINGLE' as const, body: '', bodyText: '', explanation: null, points: 1, options: [
        { id: 's1', text: '', isCorrect: true, side: null, matchKey: null },
        { id: 's2', text: '', isCorrect: false, side: null, matchKey: null },
      ] },
      { id: 'multiple', type: 'MULTIPLE' as const, body: '', bodyText: '', explanation: null, points: 2, options: [
        { id: 'm1', text: '', isCorrect: true, side: null, matchKey: null },
        { id: 'm2', text: '', isCorrect: true, side: null, matchKey: null },
      ] },
      { id: 'matching', type: 'MATCHING' as const, body: '', bodyText: '', explanation: null, points: 1, options: [
        { id: 'l1', text: '', isCorrect: false, side: 'LEFT', matchKey: 'a' },
        { id: 'r1', text: '', isCorrect: false, side: 'RIGHT', matchKey: 'a' },
      ] },
      { id: 'truth', type: 'TRUE_FALSE' as const, body: '', bodyText: '', explanation: null, points: 1, options: [
        { id: 't1', text: '', isCorrect: true, side: null, matchKey: null },
      ] },
    ],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  findFirstExam.mockResolvedValue({ id: 'exam-1' })
  findUniqueAttempt.mockResolvedValue({ id: 'attempt-1', status: 'IN_PROGRESS', deadlineAt, snapshot: snapshot() })
  findFirstAttempt.mockResolvedValue(null)
  finalizeExpired.mockResolvedValue({ status: 'EXPIRED', score: 0, maxScore: 1, percentage: 0 })
  claimAttempt.mockResolvedValue({ count: 1 })
  transaction.mockImplementation((callback: (transaction: unknown) => unknown) => callback({
    attempt: { findUnique: findUniqueAttempt, findFirst: findFirstAttempt, updateMany: claimAttempt },
    answer: { upsert: upsertAnswer, deleteMany: deleteAnswers },
  }))
  upsertAnswer.mockResolvedValue({ updatedAt: now })
})

describe('saveAnswer', () => {
  it.each([
    ['single', ['s1']],
    ['multiple', ['m1', 'm2']],
    ['matching', [{ leftId: 'l1', rightId: 'r1' }]],
    ['truth', { t1: true }],
  ])('saves a valid %s response', async (questionId, response) => {
    await expect(saveAnswer({ code: 'abcd2345', questionId, response, studentId: 'student-1', now })).resolves.toEqual({ savedAt: now, serverTime: now })
    expect(upsertAnswer).toHaveBeenCalledWith(expect.objectContaining({ where: { attemptId_questionId: { attemptId: 'attempt-1', questionId } } }))
  })

  it.each([
    ['single', ['s1', 's2']],
    ['single', ['unknown']],
    ['multiple', ['m1', 'm1']],
    ['matching', [{ leftId: 'l1', rightId: 'r1' }, { leftId: 'l1', rightId: 'r1' }]],
    ['matching', [{ leftId: 'l1', rightId: 'unknown' }]],
    ['truth', { unknown: true }],
    ['truth', { t1: 'true' }],
  ])('rejects invalid %s response', async (questionId, response) => {
    await expect(saveAnswer({ code: 'abcd2345', questionId, response, studentId: 'student-1', now })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    expect(upsertAnswer).not.toHaveBeenCalled()
  })

  it.each([
    ['single', []],
    ['multiple', []],
    ['matching', []],
    ['truth', {}],
  ])('clears an empty %s response', async (questionId, response) => {
    await saveAnswer({ code: 'abcd2345', questionId, response, studentId: 'student-1', now })
    expect(deleteAnswers).toHaveBeenCalledWith({ where: { attemptId: 'attempt-1', questionId } })
    expect(upsertAnswer).not.toHaveBeenCalled()
  })

  it('uses the guest token hash and supports repeated saves', async () => {
    findUniqueAttempt.mockResolvedValue(null)
    findFirstAttempt.mockResolvedValue({ id: 'guest-attempt', status: 'IN_PROGRESS', deadlineAt, snapshot: snapshot() })
    await saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s1'], cookieToken: 'guest-token', now })
    await saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s2'], cookieToken: 'guest-token', now })
    expect(findFirstAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ examId: 'exam-1', tokenHash: expect.any(String) }) }))
    expect(upsertAnswer).toHaveBeenCalledTimes(2)
  })

  it('rejects unknown questions and finished attempts', async () => {
    await expect(saveAnswer({ code: 'abcd2345', questionId: 'missing', response: [], studentId: 'student-1', now })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    findUniqueAttempt.mockResolvedValue({ id: 'attempt-1', status: 'SUBMITTED', deadlineAt, snapshot: snapshot() })
    await expect(saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s1'], studentId: 'student-1', now })).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('allows the grace period and rejects later saves', async () => {
    const grace = new Date(deadlineAt.getTime() + ANSWER_SAVE_GRACE_MS)
    await expect(saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s1'], studentId: 'student-1', now: grace })).resolves.toBeDefined()
    const late = new Date(grace.getTime() + 1)
    await expect(saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s1'], studentId: 'student-1', now: late })).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('does not find another person\'s guest cookie', async () => {
    findUniqueAttempt.mockResolvedValue(null)
    findFirstAttempt.mockResolvedValue(null)
    await expect(saveAnswer({ code: 'abcd2345', questionId: 'single', response: ['s1'], cookieToken: 'other-cookie', now })).rejects.toBeInstanceOf(SaveAnswerError)
    expect(upsertAnswer).not.toHaveBeenCalled()
  })
})
