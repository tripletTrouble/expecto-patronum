import { getRouterParam, setHeader } from 'h3'

import { requireRole } from '../../../utils/require-role'
import {
  getStudentExamResult,
  StudentResultError,
  studentAttemptIdSchema,
} from '../../../utils/student-results'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const student = await requireRole(event, ['STUDENT'])
  const params = studentAttemptIdSchema.safeParse({ attemptId: getRouterParam(event, 'attemptId') })

  if (!params.success) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID hasil ujian tidak valid' })
  }

  try {
    return await getStudentExamResult(student.id, params.data.attemptId)
  }
  catch (error: unknown) {
    if (error instanceof StudentResultError) {
      throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    }
    throw error
  }
})
