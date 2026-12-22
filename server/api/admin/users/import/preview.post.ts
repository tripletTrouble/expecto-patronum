import { getHeader, readBody } from 'h3'

import {
  MAX_IMPORT_CSV_BYTES,
  previewStudentImport,
  studentImportBodySchema,
  StudentImportCsvError,
} from '../../../../utils/admin-user-import'
import { requireRole } from '../../../../utils/require-role'

export default defineEventHandler(async (event) => {
  await requireRole(event, ['ADMIN'])

  const contentLength = Number(getHeader(event, 'content-length') ?? 0)
  if (contentLength > MAX_IMPORT_CSV_BYTES + 4096) {
    throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'Ukuran berkas CSV maksimal 256 KB' })
  }

  const result = studentImportBodySchema.safeParse(await readBody(event))
  if (!result.success) {
    throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Berkas CSV tidak valid' })
  }

  try {
    return await previewStudentImport(result.data.csv)
  }
  catch (error: unknown) {
    if (error instanceof StudentImportCsvError) {
      throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: error.message })
    }
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Pratinjau impor siswa gagal' })
  }
})
