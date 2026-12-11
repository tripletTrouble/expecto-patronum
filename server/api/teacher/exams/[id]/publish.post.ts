import { getRouterParam } from 'h3'

import { requireRole } from '../../../../utils/require-role'
import { examIdSchema, publishTeacherExam, TeacherExamError } from '../../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = examIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  try {
    return await publishTeacherExam(teacher.id, result.data.id)
  }
  catch (error: unknown) {
    if (error instanceof TeacherExamError) {
      if (error.code === 'NOT_FOUND') throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
      if (error.code === 'INVALID_FOR_PUBLICATION') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: 'Ujian belum dapat dipublikasikan', data: { problems: JSON.parse(error.message) } })
    }
    throw error
  }
})
