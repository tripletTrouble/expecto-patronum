import type { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import { buildTeacherResultDetail, type TeacherResultDetail } from './teacher-results'
import { finalizeAttempt, FinalizeAttemptError, FINALIZE_GRACE_MS } from './finalize-attempt'
import { prisma } from './prisma'

export const studentAttemptIdSchema = z.object({
  attemptId: z.string().cuid(),
}).strict()

const studentResultAttemptSelect = {
  id: true,
  status: true,
  guestName: true,
  startedAt: true,
  deadlineAt: true,
  submittedAt: true,
  score: true,
  maxScore: true,
  snapshot: true,
  user: { select: { name: true } },
  answers: {
    select: { questionId: true, response: true, score: true },
  },
  exam: { select: { id: true, title: true } },
} as const

const inProgressAttemptSelect = {
  deadlineAt: true,
  exam: { select: { code: true } },
} as const

type StudentResultAttempt = Prisma.AttemptGetPayload<{ select: typeof studentResultAttemptSelect }>

export class StudentResultError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND',
    message: string,
  ) {
    super(message)
    this.name = 'StudentResultError'
  }
}

export type StudentResultResponse = {
  exam: { id: string, title: string }
  result: TeacherResultDetail
}

export async function getStudentExamResult(userId: string, attemptId: string, now = new Date()): Promise<StudentResultResponse> {
  let attempt = await prisma.attempt.findFirst({
    where: {
      id: attemptId,
      userId,
      status: { in: ['SUBMITTED', 'EXPIRED'] },
    },
    select: studentResultAttemptSelect,
  })

  if (!attempt) {
    const inProgressAttempt = await prisma.attempt.findFirst({
      where: { id: attemptId, userId, status: 'IN_PROGRESS' },
      select: inProgressAttemptSelect,
    })
    if (!inProgressAttempt || now.getTime() <= inProgressAttempt.deadlineAt.getTime() + FINALIZE_GRACE_MS) {
      throw new StudentResultError('NOT_FOUND', 'Hasil ujian tidak ditemukan')
    }

    try {
      await finalizeAttempt({
        code: inProgressAttempt.exam.code,
        studentId: userId,
        reason: 'expired',
        now,
      })
    }
    catch (error: unknown) {
      if (error instanceof FinalizeAttemptError) {
        throw new StudentResultError('NOT_FOUND', 'Hasil ujian tidak ditemukan')
      }
      throw error
    }

    attempt = await prisma.attempt.findFirst({
      where: {
        id: attemptId,
        userId,
        status: { in: ['SUBMITTED', 'EXPIRED'] },
      },
      select: studentResultAttemptSelect,
    })
  }

  if (!attempt) throw new StudentResultError('NOT_FOUND', 'Hasil ujian tidak ditemukan')

  return {
    exam: attempt.exam,
    result: buildTeacherResultDetail(attempt as StudentResultAttempt),
  }
}
