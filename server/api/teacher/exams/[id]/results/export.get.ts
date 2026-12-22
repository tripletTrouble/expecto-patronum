import { getRouterParam, setHeader } from 'h3'

import { requireRole } from '../../../../../utils/require-role'
import {
  exportTeacherExamResults,
  teacherResultIdSchema,
  TeacherResultError,
} from '../../../../../utils/teacher-results'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const teacher = await requireRole(event, ['TEACHER'])
  const params = teacherResultIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!params.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  try {
    const result = await exportTeacherExamResults(teacher.id, params.data.id)
    setHeader(event, 'Content-Type', 'text/csv; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="exam-results-${params.data.id}.csv"`)
    return result.csv
  }
  catch (error: unknown) {
    if (error instanceof TeacherResultError) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    throw error
  }
})
