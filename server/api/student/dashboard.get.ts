import { setHeader } from 'h3'

import { requireRole } from '../../utils/require-role'
import { getStudentDashboard } from '../../utils/student-dashboard'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const student = await requireRole(event, ['STUDENT'])
  return getStudentDashboard(student.id)
})
