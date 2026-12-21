import { createHash } from 'node:crypto'

import { Prisma } from '../../prisma/generated/prisma/client'

import { normalizeExamCode } from './exam-code'
import { gradeAttempt, toPercentage, type AttemptGrade } from './grading'
import type { ExamSnapshot } from './exam-snapshot'
import { prisma } from './prisma'

export const FINALIZE_GRACE_MS = 5_000
export const FINALIZE_TRANSACTION_TIMEOUT_MS = 15_000

export type FinalizeReason = 'submitted' | 'expired'

type FinalizeAttemptInput = {
  code: string
  reason: FinalizeReason
  studentId?: string
  cookieToken?: string
  now?: Date
}

export type FinalizedAttempt = {
  status: 'SUBMITTED' | 'EXPIRED'
  score: number
  maxScore: number
  percentage: number
}

export class FinalizeAttemptError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'TOO_EARLY',
    message: string,
  ) {
    super(message)
    this.name = 'FinalizeAttemptError'
  }
}

const attemptSelect = {
  id: true,
  status: true,
  deadlineAt: true,
  snapshot: true,
  score: true,
  maxScore: true,
  answers: { select: { questionId: true, response: true } },
} as const

const attemptLookupSelect = {
  id: true,
  status: true,
  deadlineAt: true,
  score: true,
  maxScore: true,
} as const

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function isSerializationConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return true
  if (!error || typeof error !== 'object' || !('cause' in error)) return false

  const cause = error.cause
  if (!cause || typeof cause !== 'object') return false
  const details = cause as Record<string, unknown>
  return details.kind === 'TransactionWriteConflict'
    || details.originalCode === '40001'
    || details.originalCode === '40P01'
}

function result(status: 'SUBMITTED' | 'EXPIRED', score: number | null, maxScore: number | null): FinalizedAttempt {
  const safeScore = score ?? 0
  const safeMaxScore = maxScore ?? 0
  return { status, score: safeScore, maxScore: safeMaxScore, percentage: toPercentage(safeScore, safeMaxScore) }
}

function grade(attempt: Prisma.AttemptGetPayload<{ select: typeof attemptSelect }>): AttemptGrade {
  return gradeAttempt(
    attempt.snapshot as unknown as ExamSnapshot,
    attempt.answers,
  )
}

export async function finalizeAttempt(input: FinalizeAttemptInput): Promise<FinalizedAttempt> {
  let code: string
  try {
    code = normalizeExamCode(input.code)
  }
  catch {
    throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
  }

  const exam = await prisma.exam.findFirst({ where: { code, status: 'PUBLISHED' }, select: { id: true } })
  if (!exam) throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')

  const now = input.now ?? new Date()
  const finalize = () => prisma.$transaction(async (transaction) => {
    const attempt = input.studentId
      ? await transaction.attempt.findUnique({ where: { examId_userId: { examId: exam.id, userId: input.studentId } }, select: attemptLookupSelect })
      : input.cookieToken
        ? await transaction.attempt.findFirst({ where: { examId: exam.id, tokenHash: hashToken(input.cookieToken) }, select: attemptLookupSelect })
        : null

    if (!attempt) throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
    if (attempt.status !== 'IN_PROGRESS') {
      return result(attempt.status, attempt.score, attempt.maxScore)
    }

    if (input.reason === 'expired' && now.getTime() <= attempt.deadlineAt.getTime() + FINALIZE_GRACE_MS) {
      throw new FinalizeAttemptError('TOO_EARLY', 'Waktu ujian belum berakhir')
    }

    const claimed = await transaction.attempt.updateMany({
      where: { id: attempt.id, status: 'IN_PROGRESS' },
      data: { status: 'IN_PROGRESS' },
    })

    if (claimed.count === 0) {
      const finished = await transaction.attempt.findUnique({ select: attemptLookupSelect, where: { id: attempt.id } })
      if (!finished || finished.status === 'IN_PROGRESS') throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
      return result(finished.status, finished.score, finished.maxScore)
    }

    // Read the snapshot and answers only after the row lock is held. This
    // serializes grading with answer saves that claim the same attempt row.
    const lockedAttempt = await transaction.attempt.findUnique({ where: { id: attempt.id }, select: attemptSelect })
    if (!lockedAttempt) throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
    if (lockedAttempt.status === 'SUBMITTED' || lockedAttempt.status === 'EXPIRED') {
      return result(lockedAttempt.status, lockedAttempt.score, lockedAttempt.maxScore)
    }

    const gradeResult = grade(lockedAttempt)
    const isLate = now.getTime() > attempt.deadlineAt.getTime() + FINALIZE_GRACE_MS
    const finalStatus = input.reason === 'expired' || isLate ? 'EXPIRED' : 'SUBMITTED'
    const finalized = await transaction.attempt.updateMany({
      where: { id: attempt.id, status: 'IN_PROGRESS' },
      data: {
        status: finalStatus,
        submittedAt: finalStatus === 'SUBMITTED' ? now : null,
        score: gradeResult.score,
        maxScore: gradeResult.maxScore,
      },
    })

    if (finalized.count === 0) throw new FinalizeAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')

    for (const question of gradeResult.questions) {
      await transaction.answer.updateMany({
        where: { attemptId: attempt.id, questionId: question.questionId },
        data: { score: question.score },
      })
    }

    return result(finalStatus, gradeResult.score, gradeResult.maxScore)
  }, { timeout: FINALIZE_TRANSACTION_TIMEOUT_MS })

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await finalize()
    }
    catch (error: unknown) {
      if (!isSerializationConflict(error) || attempt === 2) throw error
      await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)))
    }
  }

  throw new Error('Attempt finalization retries exhausted')
}
