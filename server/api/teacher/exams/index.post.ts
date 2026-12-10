import { readBody } from 'h3'

import { requireRole } from '../../../utils/require-role'
import { createTeacherExam, examBodySchema } from '../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = examBodySchema.safeParse(await readBody(event))
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: result.error.issues[0]?.message ?? 'Data ujian tidak valid', data: { fieldErrors: result.error.flatten().fieldErrors } })
  return createTeacherExam(teacher.id, result.data)
})
