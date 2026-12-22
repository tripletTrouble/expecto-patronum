import { getRouterParam, setHeader } from 'h3'

import { requireRole } from '../../../../../utils/require-role'
import {
  getTeacherExamResult,
  teacherAttemptIdSchema,
  TeacherResultError,
} from '../../../../../utils/teacher-results'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const teacher = await requireRole(event, ['TEACHER'])
  const params = teacherAttemptIdSchema.safeParse({
    id: getRouterParam(event, 'id'),
    attemptId: getRouterParam(event, 'attemptId'),
  })
  if (!params.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID hasil ujian tidak valid' })
  try {
    return await getTeacherExamResult(teacher.id, params.data.id, params.data.attemptId)
  }
  catch (error: unknown) {
    if (error instanceof TeacherResultError) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    throw error
  }
})
