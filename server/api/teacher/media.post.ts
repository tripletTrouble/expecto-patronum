import { getHeader, readMultipartFormData } from 'h3'
import { ZodError, z } from 'zod'

import { requireRole } from '../../utils/require-role'
import { MediaValidationError, MAX_UPLOAD_BYTES, storeProcessedImage } from '../../utils/media'
import { RateLimitExceededError, RateLimitUnavailableError, enforceRateLimit } from '../../utils/rate-limit'

const multipartPartSchema = z.object({
  name: z.literal('file'),
  filename: z.string().max(255).optional(),
  type: z.string().max(100).optional(),
}).strict()

export default defineEventHandler(async (event) => {
  const teacher = await requireRole(event, ['TEACHER'])

  try {
    await enforceRateLimit(event, 'mediaUpload', teacher.email)
    const contentLength = Number(getHeader(event, 'content-length') ?? 0)
    if (contentLength > MAX_UPLOAD_BYTES + 64 * 1024) throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'Ukuran gambar maksimal 2 MB' })

    const parts = await readMultipartFormData(event)
    const file = parts?.find(part => part.name === 'file' && part.data)
    if (!file?.data) throw new MediaValidationError('File gambar wajib diisi')
    multipartPartSchema.parse({ name: file.name, filename: file.filename, type: file.type })
    if (file.data.byteLength > MAX_UPLOAD_BYTES) throw createError({ statusCode: 413, statusMessage: 'Payload Too Large', message: 'Ukuran gambar maksimal 2 MB' })

    return await storeProcessedImage(teacher.id, file.data)
  }
  catch (error: unknown) {
    if (error instanceof MediaValidationError || error instanceof ZodError) throw createError({ statusCode: 400, statusMessage: 'Bad Request', message: 'Data gambar tidak valid' })
    if (error instanceof RateLimitExceededError) throw createError({ statusCode: 429, statusMessage: 'Too Many Requests', message: error.message })
    if (error instanceof RateLimitUnavailableError) throw createError({ statusCode: 503, statusMessage: 'Service Unavailable', message: error.message })
    throw error
  }
})
