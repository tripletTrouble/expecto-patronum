import { getRouterParam, readBody } from 'h3'

import { requireRole } from '../../../utils/require-role'
import { examBodySchema, examIdSchema, TeacherExamError, updateTeacherExam } from '../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const idResult = examIdSchema.safeParse({ id: getRouterParam(event, 'id') })
  if (!idResult.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'ID ujian tidak valid' })
  const bodyResult = examBodySchema.safeParse(await readBody(event))
  if (!bodyResult.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: bodyResult.error.issues[0]?.message ?? 'Data ujian tidak valid', data: { fieldErrors: bodyResult.error.flatten().fieldErrors } })
  try {
    return await updateTeacherExam(teacher.id, idResult.data.id, bodyResult.data)
  }
  catch (error: unknown) {
    if (error instanceof TeacherExamError) {
      if (error.code === 'NOT_FOUND') throw createError({ statusCode: 404, statusMessage: 'Not Found', message: error.message })
      if (error.code === 'PUBLISHED') throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
    }
    throw error
  }
})
