import { getRouterParam, readBody, setCookie } from 'h3'

import { normalizeExamCode } from '../../utils/exam-code'
import { RateLimitExceededError, RateLimitUnavailableError, enforceRateLimit } from '../../utils/rate-limit'
import { publicExamCodeSchema } from '../../utils/public-exams'
import { prisma } from '../../utils/prisma'
import {
  getAttemptCookieToken,
  guestAttemptBodySchema,
  guestAttemptCookieName,
  startAttempt,
  StartAttemptError,
} from '../../utils/start-attempt'

const notFound = () => createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian tidak ditemukan' })

export default defineEventHandler(async (event) => {
  const rawCode = getRouterParam(event, 'code') ?? ''
  const parsedCode = publicExamCodeSchema.safeParse({ code: rawCode })
  if (!parsedCode.success) throw notFound()

  let code: string
  try {
    code = normalizeExamCode(parsedCode.data.code)
  }
  catch {
    throw notFound()
  }

  try {
    await enforceRateLimit(event, 'attemptStart', code)
  }
  catch (error: unknown) {
    if (error instanceof RateLimitExceededError) throw createError({ statusCode: 429, statusMessage: 'Too Many Requests', message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' })
    if (error instanceof RateLimitUnavailableError) throw createError({ statusCode: 503, statusMessage: 'Service Unavailable', message: 'Layanan sedang sibuk. Silakan coba lagi.' })
    throw error
  }

  const session = await getUserSession(event)
  const sessionUserId = session.user?.id
  const user = sessionUserId
    ? await prisma.user.findUnique({ where: { id: sessionUserId }, select: { id: true, role: true, status: true } })
    : null
  const body = await readBody(event).catch(() => undefined)
  const cookieToken = getAttemptCookieToken(event)
  const parsedGuestBody = guestAttemptBodySchema.optional().safeParse(body)
  if (!parsedGuestBody.success) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Data peserta tidak valid' })
  }

  try {
    const result = await startAttempt({
      code,
      user: user ?? undefined,
      guest: parsedGuestBody.data,
      cookieToken,
    })

    if (result.guestToken) {
      setCookie(event, guestAttemptCookieName, result.guestToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: `/api/exam/${code}`,
        expires: result.deadlineAt,
      })
    }

    const { guestToken: _guestToken, ...response } = result
    return response
  }
  catch (error: unknown) {
    if (error instanceof StartAttemptError) {
      const startError: StartAttemptError = error
      if (startError.code === 'NOT_FOUND') throw notFound()
      if (startError.code === 'UNAUTHORIZED') throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: startError.message })
      if (startError.code === 'FORBIDDEN') throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: startError.message })
      if (startError.code === 'FINISHED' || startError.code === 'GUEST_FINISHED') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: startError.message })
      if (startError.code === 'INVALID_GUEST') throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: startError.message })
    }
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Ujian gagal dimulai' })
  }
})
