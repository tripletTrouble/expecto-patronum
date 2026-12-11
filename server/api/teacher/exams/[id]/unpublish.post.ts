import { getRouterParam } from 'h3'

import { requireRole } from '../../../../utils/require-role'
import { examIdSchema, TeacherExamError, unpublishTeacherExam } from '../../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = examIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  try {
    return await unpublishTeacherExam(teacher.id, result.data.id)
  }
  catch (error: unknown) {
    if (error instanceof TeacherExamError && error.code === 'NOT_FOUND') throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    throw error
  }
})
