import { getHeader, readBody } from 'h3'

import {
  commitStudentImport,
  MAX_IMPORT_CSV_BYTES,
  studentImportBodySchema,
  StudentImportCsvError,
  StudentImportDuplicateEmailError,
  StudentImportInvalidDataError,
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
    return await commitStudentImport(result.data.csv)
  }
  catch (error: unknown) {
    if (error instanceof StudentImportCsvError) {
      throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: error.message })
    }
    if (error instanceof StudentImportInvalidDataError) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Bad Request',
        message: 'Data CSV tidak valid. Periksa kembali berkas Anda.',
        data: error.preview,
      })
    }
    if (error instanceof StudentImportDuplicateEmailError) {
      throw createError({ statusCode: 409, statusMessage: 'Conflict', message: error.message })
    }
    throw createError({ statusCode: 500, statusMessage: 'Internal Server Error', message: 'Impor siswa gagal' })
  }
})
