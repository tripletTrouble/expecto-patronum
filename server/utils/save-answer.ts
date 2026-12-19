import { createHash } from 'node:crypto'

import type { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import { normalizeExamCode } from './exam-code'
import type { ExamSnapshot, ExamSnapshotQuestion } from './exam-snapshot'
import { prisma } from './prisma'
import { finalizeAttempt, FINALIZE_GRACE_MS } from './finalize-attempt'

export const ANSWER_SAVE_GRACE_MS = FINALIZE_GRACE_MS
export const ANSWER_SAVE_MAX_BODY_BYTES = 16 * 1024

export const saveAnswerBodySchema = z.object({ response: z.unknown() }).strict()

type SaveAnswerInput = {
  code: string
  questionId: string
  response: unknown
  studentId?: string
  cookieToken?: string
  now?: Date
}

export type SaveAnswerResult = {
  savedAt: Date
  serverTime: Date
}

export class SaveAnswerError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'INVALID_RESPONSE' | 'CONFLICT',
    message: string,
  ) {
    super(message)
    this.name = 'SaveAnswerError'
  }
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function hasUniqueIds(ids: string[]) {
  return new Set(ids).size === ids.length
}

function validateResponse(question: ExamSnapshotQuestion, response: unknown) {
  const optionIds = new Set(question.options.map(option => option.id))

  if (question.type === 'SINGLE' || question.type === 'MULTIPLE') {
    if (!isStringArray(response) || !hasUniqueIds(response) || response.some(id => !optionIds.has(id))) return false
    return question.type === 'SINGLE' ? response.length === 0 || response.length === 1 : true
  }

  if (question.type === 'TRUE_FALSE') {
    if (!isRecord(response)) return false
    return Object.entries(response).every(([id, value]) => optionIds.has(id) && typeof value === 'boolean')
  }

  if (!Array.isArray(response)) return false
  const leftIds = new Set(question.options.filter(option => option.side === 'LEFT').map(option => option.id))
  const rightIds = new Set(question.options.filter(option => option.side === 'RIGHT').map(option => option.id))
  const usedLeft = new Set<string>()
  const usedRight = new Set<string>()
  return response.every((pair) => {
    if (!isRecord(pair) || typeof pair.leftId !== 'string' || typeof pair.rightId !== 'string') return false
    if (!leftIds.has(pair.leftId) || !rightIds.has(pair.rightId)) return false
    if (usedLeft.has(pair.leftId) || usedRight.has(pair.rightId)) return false
    usedLeft.add(pair.leftId)
    usedRight.add(pair.rightId)
    return true
  })
}

function isEmptyResponse(question: ExamSnapshotQuestion, response: unknown) {
  return (question.type === 'SINGLE' || question.type === 'MULTIPLE' || question.type === 'MATCHING')
    ? Array.isArray(response) && response.length === 0
    : isRecord(response) && Object.keys(response).length === 0
}

export async function saveAnswer(input: SaveAnswerInput): Promise<SaveAnswerResult> {
  let code: string
  try {
    code = normalizeExamCode(input.code)
  }
  catch {
    throw new SaveAnswerError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
  }

  const exam = await prisma.exam.findFirst({ where: { code, status: 'PUBLISHED' }, select: { id: true } })
  if (!exam) throw new SaveAnswerError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')

  const now = input.now ?? new Date()
  const attemptSelect = { id: true, status: true, deadlineAt: true, snapshot: true } as const

  try {
    return await prisma.$transaction(async (transaction) => {
      const attempt = input.studentId
        ? await transaction.attempt.findUnique({ where: { examId_userId: { examId: exam.id, userId: input.studentId } }, select: attemptSelect })
        : input.cookieToken
          ? await transaction.attempt.findFirst({ where: { examId: exam.id, tokenHash: hashToken(input.cookieToken) }, select: attemptSelect })
          : null

      if (!attempt) throw new SaveAnswerError('NOT_FOUND', 'Ujian atau percobaan tidak ditemukan')
      if (attempt.status !== 'IN_PROGRESS') throw new SaveAnswerError('CONFLICT', 'Ujian ini sudah selesai')
      if (now.getTime() > attempt.deadlineAt.getTime() + ANSWER_SAVE_GRACE_MS) throw new SaveAnswerError('CONFLICT', 'Waktu ujian telah berakhir')

      // Claim the attempt row immediately before writing. PostgreSQL holds this
      // row lock until commit, so finalization cannot pass this check and then
      // leave an answer write behind.
      const claimed = await transaction.attempt.updateMany({ where: { id: attempt.id, status: 'IN_PROGRESS' }, data: { status: 'IN_PROGRESS' } })
      if (claimed.count === 0) throw new SaveAnswerError('CONFLICT', 'Ujian ini sudah selesai')

      const snapshot = attempt.snapshot as unknown as ExamSnapshot
      const question = snapshot.questions.find(item => item.id === input.questionId)
      if (!question) throw new SaveAnswerError('NOT_FOUND', 'Soal tidak ditemukan dalam percobaan ini')
      if (!validateResponse(question, input.response)) throw new SaveAnswerError('INVALID_RESPONSE', 'Jawaban tidak valid')

      if (isEmptyResponse(question, input.response)) {
        await transaction.answer.deleteMany({ where: { attemptId: attempt.id, questionId: question.id } })
        return { savedAt: now, serverTime: now }
      }

      const answer = await transaction.answer.upsert({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
        create: { attemptId: attempt.id, questionId: question.id, response: input.response as Prisma.InputJsonValue },
        update: { response: input.response as Prisma.InputJsonValue },
        select: { updatedAt: true },
      })
      return { savedAt: answer.updatedAt, serverTime: now }
    })
  }
  catch (error: unknown) {
    if (error instanceof SaveAnswerError && error.code === 'CONFLICT' && error.message === 'Waktu ujian telah berakhir') {
      await finalizeAttempt({ code, reason: 'expired', studentId: input.studentId, cookieToken: input.cookieToken, now })
    }
    throw error
  }
}
