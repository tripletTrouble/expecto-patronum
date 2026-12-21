import { getCookie, getRouterParam, readBody } from 'h3'
import { z } from 'zod'

import { finalizeAttempt, FinalizeAttemptError } from '../../../utils/finalize-attempt'
import { normalizeExamCode } from '../../../utils/exam-code'
import { guestAttemptCookieName } from '../../../utils/start-attempt'
import { prisma } from '../../../utils/prisma'

const bodySchema = z.object({}).strict()
const codeSchema = z.object({ code: z.string() }).strict()
const notFound = () => createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian atau percobaan tidak ditemukan' })

export default defineEventHandler(async (event) => {
  const parsedCode = codeSchema.safeParse({ code: getRouterParam(event, 'code') ?? '' })
  if (!parsedCode.success) throw notFound()

  let code: string
  try {
    code = normalizeExamCode(parsedCode.data.code)
  }
  catch {
    throw notFound()
  }

  let body: unknown
  try {
    body = await readBody(event)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Data pengiriman tidak valid' })
  }
  if (!bodySchema.safeParse(body === undefined ? {} : body).success) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Data pengiriman tidak valid' })
  }

  const session = await getUserSession(event)
  const sessionUserId = session.user?.id
  const user = sessionUserId
    ? await prisma.user.findUnique({ where: { id: sessionUserId }, select: { id: true, role: true } })
    : null
  const studentId = user?.role === 'STUDENT' ? user.id : undefined

  try {
    return await finalizeAttempt({
      code,
      reason: 'submitted',
      studentId,
      cookieToken: getCookie(event, guestAttemptCookieName),
    })
  }
  catch (error: unknown) {
    if (error instanceof FinalizeAttemptError) {
      if (error.code === 'NOT_FOUND') throw notFound()
      if (error.code === 'TOO_EARLY') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
    }
    console.error('exam submit failed', error instanceof Error
      ? { name: error.name, message: error.message }
      : { name: 'UnknownError' })
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Ujian gagal dikirim' })
  }
})
