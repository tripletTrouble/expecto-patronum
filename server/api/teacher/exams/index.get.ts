import { getQuery } from 'h3'

import { requireRole } from '../../../utils/require-role'
import { examQuerySchema, listTeacherExams } from '../../../utils/teacher-exams'

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])
  const result = examQuerySchema.safeParse(getQuery(event))
  if (!result.success) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Parameter ujian tidak valid' })
  return listTeacherExams(teacher.id, result.data)
})
