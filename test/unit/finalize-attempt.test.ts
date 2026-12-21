import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FINALIZE_GRACE_MS, FINALIZE_TRANSACTION_TIMEOUT_MS, finalizeAttempt } from '../../server/utils/finalize-attempt'

const { findFirstExam, transaction, findUniqueAttempt, findFirstAttempt, updateAttempt, updateAnswers } = vi.hoisted(() => ({
  findFirstExam: vi.fn(),
  transaction: vi.fn(),
  findUniqueAttempt: vi.fn(),
  findFirstAttempt: vi.fn(),
  updateAttempt: vi.fn(),
  updateAnswers: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: { exam: { findFirst: findFirstExam }, $transaction: transaction },
}))

const now = new Date('2026-12-15T08:00:00.000Z')
const deadlineAt = new Date('2026-12-15T09:00:00.000Z')

function snapshot() {
  return {
    version: 1 as const,
    questions: [{
      id: 'q1', type: 'SINGLE' as const, body: '', bodyText: '', explanation: null, points: 1,
      options: [
        { id: 'correct', text: '', isCorrect: true, side: null, matchKey: null },
        { id: 'wrong', text: '', isCorrect: false, side: null, matchKey: null },
      ],
    }],
  }
}

function inProgressAttempt() {
  return { id: 'attempt-1', status: 'IN_PROGRESS' as const, deadlineAt, snapshot: snapshot(), answers: [{ questionId: 'q1', response: ['correct'] }] }
}

beforeEach(() => {
  vi.clearAllMocks()
  findFirstExam.mockResolvedValue({ id: 'exam-1' })
  findUniqueAttempt.mockResolvedValue(inProgressAttempt())
  findFirstAttempt.mockResolvedValue(null)
  updateAttempt.mockResolvedValue({ count: 1 })
  updateAnswers.mockResolvedValue({ count: 1 })
  transaction.mockImplementation((callback: (tx: unknown) => unknown) => callback({
    attempt: { findUnique: findUniqueAttempt, findFirst: findFirstAttempt, updateMany: updateAttempt },
    answer: { updateMany: updateAnswers },
  }))
})

describe('finalizeAttempt', () => {
  it('retries driver adapter transaction write conflicts', async () => {
    transaction
      .mockRejectedValueOnce({
        name: 'DriverAdapterError',
        cause: { kind: 'TransactionWriteConflict', originalCode: '40001' },
      })
      .mockImplementationOnce((callback: (tx: unknown) => unknown) => callback({
        attempt: { findUnique: findUniqueAttempt, findFirst: findFirstAttempt, updateMany: updateAttempt },
        answer: { updateMany: updateAnswers },
      }))

    await expect(finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now })).resolves.toMatchObject({
      status: 'SUBMITTED', score: 1, maxScore: 1,
    })
    expect(transaction).toHaveBeenCalledTimes(2)
  })

  it('submits and grades the saved snapshot in one transaction', async () => {
    await expect(finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now })).resolves.toEqual({
      status: 'SUBMITTED', score: 1, maxScore: 1, percentage: 100,
    })

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { timeout: FINALIZE_TRANSACTION_TIMEOUT_MS })
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'attempt-1', status: 'IN_PROGRESS' },
      data: expect.objectContaining({ status: 'SUBMITTED', submittedAt: now, score: 1, maxScore: 1 }),
    }))
    expect(updateAnswers).toHaveBeenCalledWith({ where: { attemptId: 'attempt-1', questionId: 'q1' }, data: { score: 1 } })
  })

  it('expires a late submit after the save grace period', async () => {
    const late = new Date(deadlineAt.getTime() + FINALIZE_GRACE_MS + 1)
    await expect(finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now: late })).resolves.toMatchObject({ status: 'EXPIRED' })
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'EXPIRED', submittedAt: null }) }))
  })

  it('returns an existing finished result without grading again', async () => {
    findUniqueAttempt.mockResolvedValue({ status: 'SUBMITTED', score: 1, maxScore: 1 })

    await expect(finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now })).resolves.toEqual({
      status: 'SUBMITTED', score: 1, maxScore: 1, percentage: 100,
    })
    expect(updateAttempt).not.toHaveBeenCalled()
    expect(updateAnswers).not.toHaveBeenCalled()
  })

  it('lets only the conditional updater finalize a simultaneous call', async () => {
    const first = inProgressAttempt()
    const second = inProgressAttempt()
    const firstUpdate = vi.fn().mockResolvedValue({ count: 1 })
    const secondUpdate = vi.fn().mockResolvedValue({ count: 0 })
    transaction
      .mockImplementationOnce((callback: (tx: unknown) => unknown) => callback({ attempt: { findUnique: vi.fn().mockResolvedValue(first), findFirst: findFirstAttempt, updateMany: firstUpdate }, answer: { updateMany: updateAnswers } }))
      .mockImplementationOnce((callback: (tx: unknown) => unknown) => callback({ attempt: { findUnique: vi.fn().mockResolvedValueOnce(second).mockResolvedValueOnce({ status: 'SUBMITTED', score: 1, maxScore: 1 }), findFirst: findFirstAttempt, updateMany: secondUpdate }, answer: { updateMany: updateAnswers } }))

    const results = await Promise.all([
      finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now }),
      finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now }),
    ])

    expect(results.map(result => result.status)).toEqual(['SUBMITTED', 'SUBMITTED'])
    expect(firstUpdate).toHaveBeenCalledTimes(2)
    expect(secondUpdate).toHaveBeenCalledTimes(1)
    expect(secondUpdate).toHaveBeenCalledTimes(1)
  })

  it('acquires the row lock before reading answers for grading', async () => {
    const operations: string[] = []
    findUniqueAttempt
      .mockImplementationOnce(async () => {
        operations.push('lookup')
        return { id: 'attempt-1', status: 'IN_PROGRESS', deadlineAt, score: null, maxScore: null }
      })
      .mockImplementationOnce(async () => {
        operations.push('read-after-lock')
        return inProgressAttempt()
      })
    updateAttempt.mockImplementation(async () => {
      operations.push('lock')
      return { count: 1 }
    })

    await finalizeAttempt({ code: 'abcd2345', reason: 'submitted', studentId: 'student-1', now })

    expect(operations).toEqual(['lookup', 'lock', 'read-after-lock', 'lock'])
  })

  it('uses the guest token lookup and rejects an early expiry', async () => {
    findFirstAttempt.mockResolvedValue(inProgressAttempt())
    await expect(finalizeAttempt({ code: 'abcd2345', reason: 'expired', cookieToken: 'guest-token', now: new Date(deadlineAt.getTime() + FINALIZE_GRACE_MS) })).rejects.toMatchObject({ code: 'TOO_EARLY' })
    expect(findFirstAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { examId: 'exam-1', tokenHash: expect.any(String) } }))
  })
})
