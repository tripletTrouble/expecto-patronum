import { getCookie, getHeader, getRouterParam, readBody } from 'h3'
import { z } from 'zod'

import { normalizeExamCode } from '../../../utils/exam-code'
import { prisma } from '../../../utils/prisma'
import { publicExamCodeSchema } from '../../../utils/public-exams'
import {
  ANSWER_SAVE_MAX_BODY_BYTES,
  saveAnswer,
  SaveAnswerError,
  saveAnswerBodySchema,
} from '../../../utils/save-answer'
import { guestAttemptCookieName } from '../../../utils/start-attempt'

const notFound = () => createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian atau soal tidak ditemukan' })
const questionIdSchema = z.string().trim().min(1).max(100)

export default defineEventHandler(async (event) => {
  const parsedCode = publicExamCodeSchema.safeParse({ code: getRouterParam(event, 'code') ?? '' })
  const parsedQuestionId = questionIdSchema.safeParse(getRouterParam(event, 'questionId') ?? '')
  if (!parsedCode.success || !parsedQuestionId.success) throw notFound()
  const questionId = parsedQuestionId.data

  let code: string
  try {
    code = normalizeExamCode(parsedCode.data.code)
  }
  catch {
    throw notFound()
  }

  const contentLength = Number(getHeader(event, 'content-length') ?? 0)
  if (contentLength > ANSWER_SAVE_MAX_BODY_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'Jawaban terlalu besar' })
  }

  let body: unknown
  try {
    body = await readBody(event)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Jawaban tidak valid' })
  }
  try {
    if (Buffer.byteLength(JSON.stringify(body) ?? '', 'utf8') > ANSWER_SAVE_MAX_BODY_BYTES) {
      throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'Jawaban terlalu besar' })
    }
  }
  catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) throw error
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Jawaban tidak valid' })
  }

  const parsedBody = saveAnswerBodySchema.safeParse(body)
  if (!parsedBody.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Jawaban tidak valid' })

  const session = await getUserSession(event)
  const sessionUserId = session.user?.id
  const user = sessionUserId
    ? await prisma.user.findUnique({ where: { id: sessionUserId }, select: { id: true, role: true } })
    : null
  const studentId = user?.role === 'STUDENT' ? user.id : undefined

  try {
    return await saveAnswer({
      code,
      questionId,
      response: parsedBody.data.response,
      studentId,
      cookieToken: getCookie(event, guestAttemptCookieName),
    })
  }
  catch (error: unknown) {
    if (error instanceof SaveAnswerError) {
      if (error.code === 'NOT_FOUND') throw notFound()
      if (error.code === 'INVALID_RESPONSE') throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: error.message })
      throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
    }
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Jawaban gagal disimpan' })
  }
})
