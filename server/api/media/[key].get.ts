import { setHeader } from 'h3'

import { createStorageDriver, isValidMediaKey } from '../../utils/storage'

export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, 'key')
  if (!key || !isValidMediaKey(key)) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Media tidak ditemukan' })

  const storage = createStorageDriver()
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  if ((process.env.STORAGE_DRIVER ?? 'local') === 'supabase') {
    return sendRedirect(event, storage.getPublicUrl(key), 302)
  }

  const file = await storage.get(key)
  if (!file) throw createError({ statusCode: 404, statusMessage: 'Not Found', message: 'Media tidak ditemukan' })
  setHeader(event, 'Content-Type', 'image/webp')
  return file
})
