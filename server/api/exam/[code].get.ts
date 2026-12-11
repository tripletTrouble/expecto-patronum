import { getRouterParam, setHeader } from 'h3'

import { normalizeExamCode } from '../../utils/exam-code'
import { RateLimitExceededError, RateLimitUnavailableError, enforceRateLimit } from '../../utils/rate-limit'
import { getPublicExamInfo, publicExamCodeSchema } from '../../utils/public-exams'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')

  const rawCode = getRouterParam(event, 'code') ?? ''
  const parsedCode = publicExamCodeSchema.safeParse({ code: rawCode })
  if (!parsedCode.success) {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian tidak ditemukan' })
  }

  let code: string
  try {
    code = normalizeExamCode(parsedCode.data.code)
  }
  catch {
    throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian tidak ditemukan' })
  }

  try {
    await enforceRateLimit(event, 'publicExamInfo', code)
  }
  catch (error: unknown) {
    if (error instanceof RateLimitExceededError) throw createError({ statusCode: 429, statusMessage: 'Too Many Requests', message: 'Terlalu banyak permintaan. Silakan coba lagi nanti.' })
    if (error instanceof RateLimitUnavailableError) throw createError({ statusCode: 503, statusMessage: 'Service Unavailable', message: 'Layanan sedang sibuk. Silakan coba lagi.' })
    throw error
  }

  const exam = await getPublicExamInfo(code)
  if (!exam) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian tidak ditemukan' })
  return exam
})
