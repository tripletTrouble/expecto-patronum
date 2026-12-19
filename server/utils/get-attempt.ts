import { createHash } from 'node:crypto'

import type { Prisma } from '../../prisma/generated/prisma/client'

import { normalizeExamCode } from './exam-code'
import { toClientExamSnapshot, type ClientExamSnapshot, type ExamSnapshot } from './exam-snapshot'
import { prisma } from './prisma'
import { finalizeAttempt, FINALIZE_GRACE_MS } from './finalize-attempt'

export class GetAttemptError extends Error {
  constructor(public readonly code: 'NOT_FOUND', message: string) {
    super(message)
    this.name = 'GetAttemptError'
  }
}

export type AttemptState = InProgressAttemptState | FinishedAttemptState

type InProgressAttemptState = {
  status: 'IN_PROGRESS'
  deadlineAt: Date
  serverTime: Date
  questions: ClientExamSnapshot
  answers: Array<{ questionId: string, response: Prisma.JsonValue }>
}

type FinishedAttemptState = {
  status: 'SUBMITTED' | 'EXPIRED'
  participantName: string
  score: number | null
  maxScore: number | null
  percentage: number | null
}

type GetAttemptInput = {
  code: string
  studentId?: string
  cookieToken?: string
  now?: Date
}

const inProgressAttemptSelect = {
  status: true,
  deadlineAt: true,
  snapshot: true,
  answers: {
    select: { questionId: true, response: true },
    orderBy: { questionId: 'asc' as const },
  },
} as const

const finishedAttemptSelect = {
  status: true,
  score: true,
  maxScore: true,
  guestName: true,
  user: { select: { name: true } },
} as const

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function percentage(score: number | null, maxScore: number | null) {
  if (score === null || maxScore === null || maxScore === 0) return null
  return score / maxScore * 100
}

function inProgressState(
  attempt: Prisma.AttemptGetPayload<{ select: typeof inProgressAttemptSelect }>,
  now: Date,
): InProgressAttemptState {
  return {
    status: 'IN_PROGRESS',
    deadlineAt: attempt.deadlineAt,
    serverTime: now,
    questions: toClientExamSnapshot(attempt.snapshot as unknown as ExamSnapshot),
    answers: attempt.answers,
  }
}

function finishedState(
  attempt: Prisma.AttemptGetPayload<{ select: typeof finishedAttemptSelect }>,
): FinishedAttemptState {
  if (attempt.status !== 'SUBMITTED' && attempt.status !== 'EXPIRED') {
    throw new Error('Unexpected in-progress attempt state')
  }

  return {
    status: attempt.status,
    participantName: attempt.user?.name ?? attempt.guestName ?? 'Peserta',
    score: attempt.score,
    maxScore: attempt.maxScore,
    percentage: percentage(attempt.score, attempt.maxScore),
  }
}

export async function getAttempt(input: GetAttemptInput): Promise<AttemptState> {
  let code: string
  try {
    code = normalizeExamCode(input.code)
  }
  catch {
    throw new GetAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
  }

  const exam = await prisma.exam.findFirst({
    where: { code, status: 'PUBLISHED' },
    select: { id: true },
  })
  if (!exam) throw new GetAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')

  const now = input.now ?? new Date()
  const select = { ...inProgressAttemptSelect, ...finishedAttemptSelect }
  const accountAttempt = input.studentId
    ? await prisma.attempt.findUnique({
        where: { examId_userId: { examId: exam.id, userId: input.studentId } },
        select,
      })
    : null
  const attempt = accountAttempt ?? (!input.studentId && input.cookieToken
    ? await prisma.attempt.findFirst({
        where: { examId: exam.id, tokenHash: hashToken(input.cookieToken) },
        select,
      })
    : null)

  if (!attempt) throw new GetAttemptError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
  if (attempt.status === 'IN_PROGRESS') {
    if (now.getTime() > attempt.deadlineAt.getTime() + FINALIZE_GRACE_MS) {
      const finalized = await finalizeAttempt({ code, studentId: input.studentId, cookieToken: input.cookieToken, reason: 'expired', now })
      return {
        ...finalized,
        participantName: attempt.user?.name ?? attempt.guestName ?? 'Peserta',
      }
    }
    return inProgressState(attempt, now)
  }
  return finishedState(attempt)
}

export { hashToken as hashAttemptToken }
