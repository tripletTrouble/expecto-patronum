import { createHash, randomBytes } from 'node:crypto'

import { Prisma } from '../../prisma/generated/prisma/client'
import type { H3Event } from 'h3'
import { z } from 'zod'

import { normalizeExamCode } from './exam-code'
import { buildExamSnapshot, type ExamSnapshot } from './exam-snapshot'
import { prisma } from './prisma'

export const guestAttemptBodySchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(100, 'Nama terlalu panjang'),
  identifier: z.string().trim().max(100, 'Identitas terlalu panjang').optional(),
}).strict()

export const guestAttemptCookieName = 'exam_attempt'

export type StartAttemptResult = {
  status: 'IN_PROGRESS'
  startedAt: Date
  deadlineAt: Date
  serverTime: Date
  guestToken?: string
}

type StartAttemptInput = {
  code: string
  user?: {
    id: string
    role: 'ADMIN' | 'TEACHER' | 'STUDENT'
    status: 'APPROVED' | 'PENDING' | 'REJECTED'
  }
  guest?: z.infer<typeof guestAttemptBodySchema>
  guestBodyInvalid?: boolean
  cookieToken?: string
  now?: Date
}

export class StartAttemptError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'FINISHED' | 'INVALID_GUEST' | 'GUEST_FINISHED',
    message: string,
  ) {
    super(message)
    this.name = 'StartAttemptError'
  }
}

const attemptSelect = {
  status: true,
  startedAt: true,
  deadlineAt: true,
} as const

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function resultFromAttempt(attempt: { status: string, startedAt: Date, deadlineAt: Date }, now: Date): StartAttemptResult {
  return { status: 'IN_PROGRESS', startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, serverTime: now }
}

async function findExam(code: string) {
  const exam = await prisma.exam.findFirst({
    where: { code, status: 'PUBLISHED' },
    select: {
      id: true,
      access: true,
      durationMin: true,
      shuffleQuestions: true,
      shuffleOptions: true,
      questions: {
        orderBy: { order: 'asc' },
        select: {
          questionId: true,
          order: true,
          question: {
            select: {
              id: true,
              type: true,
              body: true,
              bodyText: true,
              explanation: true,
              points: true,
              options: {
                orderBy: { sortOrder: 'asc' },
                select: { id: true, text: true, isCorrect: true, side: true, matchKey: true, sortOrder: true },
              },
            },
          },
        },
      },
    },
  })
  if (!exam) throw new StartAttemptError('NOT_FOUND', 'Ujian tidak ditemukan')
  return exam
}

async function getAccountAttempt(examId: string, userId: string, now: Date) {
  const attempt = await prisma.attempt.findUnique({ where: { examId_userId: { examId, userId } }, select: attemptSelect })
  if (!attempt) return null
  if (attempt.status !== 'IN_PROGRESS') throw new StartAttemptError('FINISHED', 'Ujian ini sudah selesai')
  return resultFromAttempt(attempt, now)
}

export async function startAttempt(input: StartAttemptInput): Promise<StartAttemptResult> {
  let code: string
  try {
    code = normalizeExamCode(input.code)
  }
  catch {
    throw new StartAttemptError('NOT_FOUND', 'Ujian tidak ditemukan')
  }

  const now = input.now ?? new Date()
  const exam = await findExam(code)
  const approvedStudent = input.user?.role === 'STUDENT' && input.user.status === 'APPROVED' ? input.user : undefined
  const isAccountAttempt = exam.access === 'ACCOUNT_ONLY' || (exam.access === 'BOTH' && approvedStudent !== undefined)

  if (exam.access === 'ACCOUNT_ONLY' && !input.user) {
    throw new StartAttemptError('UNAUTHORIZED', 'Login sebagai siswa diperlukan untuk mengikuti ujian ini')
  }
  if (exam.access === 'ACCOUNT_ONLY' && !approvedStudent) {
    throw new StartAttemptError('FORBIDDEN', 'Hanya siswa yang disetujui yang dapat mengikuti ujian ini')
  }
  if (input.guestBodyInvalid && isAccountAttempt) {
    throw new StartAttemptError('INVALID_GUEST', 'Data peserta tidak valid')
  }
  if (isAccountAttempt && approvedStudent) {
    const existing = await getAccountAttempt(exam.id, approvedStudent.id, now)
    if (existing) return existing
  }
  const tokenHash = input.cookieToken ? hashToken(input.cookieToken) : undefined
  if (!isAccountAttempt && tokenHash) {
    const existing = await prisma.attempt.findFirst({ where: { examId: exam.id, tokenHash }, select: attemptSelect })
    if (existing?.status === 'IN_PROGRESS') return resultFromAttempt(existing, now)
    if (existing) throw new StartAttemptError('GUEST_FINISHED', 'Ujian ini sudah selesai')
  }
  if (!isAccountAttempt && (input.guestBodyInvalid || !input.guest)) {
    throw new StartAttemptError('INVALID_GUEST', 'Data peserta tamu tidak valid')
  }

  const startedAt = now
  const deadlineAt = new Date(startedAt.getTime() + exam.durationMin * 60 * 1000)
  const snapshot: ExamSnapshot = buildExamSnapshot(exam)
  const guestToken = isAccountAttempt ? undefined : randomBytes(32).toString('hex')

  try {
    const attempt = await prisma.attempt.create({
      data: {
        examId: exam.id,
        userId: isAccountAttempt ? approvedStudent?.id : undefined,
        guestName: isAccountAttempt ? undefined : input.guest?.name,
        guestIdentifier: isAccountAttempt ? undefined : input.guest?.identifier || undefined,
        tokenHash: guestToken ? hashToken(guestToken) : undefined,
        status: 'IN_PROGRESS',
        startedAt,
        deadlineAt,
        snapshot: snapshot as Prisma.InputJsonValue,
      },
      select: attemptSelect,
    })
    return { ...resultFromAttempt(attempt, now), ...(guestToken ? { guestToken } : {}) }
  }
  catch (error: unknown) {
    if (isAccountAttempt && isUniqueConstraintError(error) && approvedStudent) {
      const existing = await getAccountAttempt(exam.id, approvedStudent.id, now)
      if (existing) return existing
    }
    throw error
  }
}

export function getAttemptCookieToken(event: H3Event) {
  return getCookie(event, guestAttemptCookieName)
}
