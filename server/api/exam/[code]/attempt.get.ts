import { getCookie, getRouterParam, setHeader } from 'h3'

import { normalizeExamCode } from '../../../utils/exam-code'
import { getAttempt, GetAttemptError } from '../../../utils/get-attempt'
import { guestAttemptCookieName } from '../../../utils/start-attempt'
import { prisma } from '../../../utils/prisma'
import { publicExamCodeSchema } from '../../../utils/public-exams'

const notFound = () => createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Ujian atau percobaan tidak ditemukan' })

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')

  const parsedCode = publicExamCodeSchema.safeParse({ code: getRouterParam(event, 'code') ?? '' })
  if (!parsedCode.success) throw notFound()

  let code: string
  try {
    code = normalizeExamCode(parsedCode.data.code)
  }
  catch {
    throw notFound()
  }

  const session = await getUserSession(event)
  const sessionUserId = session.user?.id
  const user = sessionUserId
    ? await prisma.user.findUnique({ where: { id: sessionUserId }, select: { id: true, role: true, status: true } })
    : null
  // Any authenticated student must resolve only their account attempt. This
  // prevents pending or rejected students from falling back to a guest token.
  const studentId = user?.role === 'STUDENT' ? user.id : undefined

  try {
    return await getAttempt({
      code,
      studentId,
      cookieToken: getCookie(event, guestAttemptCookieName),
    })
  }
  catch (error: unknown) {
    if (error instanceof GetAttemptError && error.code === 'NOT_FOUND') throw notFound()
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Percobaan ujian gagal dimuat' })
  }
})
