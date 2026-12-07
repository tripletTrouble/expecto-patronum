import { randomUUID } from 'node:crypto'

import { afterAll, describe, expect, it } from 'vitest'

import { createStorageDriver, isValidMediaKey } from '../../server/utils/storage'

const enabled = process.env.M2_SUPABASE_INTEGRATION === '1'
  && Boolean(process.env.SUPABASE_URL)
  && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)

describe.skipIf(!enabled)('Supabase media integration', () => {
  const key = `${randomUUID().replaceAll('-', '')}m2.webp`.slice(0, 32) + '.webp'
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'media'

  afterAll(async () => {
    const url = `${process.env.SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeURIComponent(key)}`
    await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
      },
    })
  })

  it('uploads and reads a real object from the configured public bucket', async () => {
    expect(isValidMediaKey(key)).toBe(true)
    const storage = createStorageDriver()
    const content = Buffer.from(`m2-integration-${randomUUID()}`)
    await storage.put(key, content, 'image/webp')

    const response = await fetch(storage.getPublicUrl(key))
    expect(response.status).toBe(200)
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content)
  })
})
