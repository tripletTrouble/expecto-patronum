import { getRouterParam } from 'h3'

import { requireRole } from '../../../utils/require-role'
import { deleteTeacherExam, examIdSchema, TeacherExamError } from '../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = examIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  try {
    await deleteTeacherExam(teacher.id, result.data.id)
    return { success: true }
  }
  catch (error: unknown) {
    if (error instanceof TeacherExamError) {
      if (error.code === 'NOT_FOUND') throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
      if (error.code === 'PUBLISHED') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
    }
    throw error
  }
})
