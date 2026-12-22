import { getQuery, getRouterParam, setHeader } from 'h3'

import { requireRole } from '../../../../utils/require-role'
import {
  listTeacherExamResults,
  teacherResultIdSchema,
  teacherResultQuerySchema,
  TeacherResultError,
} from '../../../../utils/teacher-results'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const teacher = await requireRole(event, ['TEACHER'])
  const params = teacherResultIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!params.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  const query = teacherResultQuerySchema.safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Parameter hasil ujian tidak valid' })
  try {
    return await listTeacherExamResults(teacher.id, params.data.id, query.data)
  }
  catch (error: unknown) {
    if (error instanceof TeacherResultError) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    throw error
  }
})
