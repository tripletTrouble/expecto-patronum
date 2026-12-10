import { getRouterParam } from 'h3'

import { requireRole } from '../../../utils/require-role'
import { deleteTeacherQuestion, questionIdSchema, TeacherQuestionError } from '../../../utils/teacher-questions'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = questionIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID soal tidak valid' })
  try {
    await deleteTeacherQuestion(teacher.id, result.data.id)
    return { success: true }
  }
  catch (error: unknown) {
    if (error instanceof TeacherQuestionError) {
      if (error.code === 'IN_USE') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
      throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
    }
    throw error
  }
})
