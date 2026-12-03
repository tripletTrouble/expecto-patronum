import { beforeEach, describe, expect, it, vi } from 'vitest'

import sharp from 'sharp'

import { MAX_OUTPUT_BYTES, processImage } from '../../server/utils/media'
import { createStorageDriver } from '../../server/utils/storage'

const { mediaFindMany } = vi.hoisted(() => ({ mediaFindMany: vi.fn() }))
vi.mock('../../server/utils/prisma', () => ({ prisma: { media: { findMany: mediaFindMany } } }))

describe('media processing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  it('rejects a non-image renamed to png', async () => {
    await expect(processImage(Buffer.from('not an image'))).rejects.toThrow('Format gambar')
  })

  it('re-encodes images to bounded, metadata-free webp', async () => {
    const input = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: 'red' } })
      .withMetadata({ exif: { IFD0: { ImageDescription: 'test exif' } } })
      .png()
      .toBuffer()
    const result = await processImage(input)
    const metadata = await sharp(result.buffer).metadata()

    expect(metadata.format).toBe('webp')
    expect(metadata.exif).toBeUndefined()
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1200)
    expect(result.buffer.byteLength).toBeLessThanOrEqual(MAX_OUTPUT_BYTES)
  })

  it('sets long-lived cache metadata for Supabase objects', async () => {
    vi.stubEnv('STORAGE_DRIVER', 'supabase')
    vi.stubEnv('SUPABASE_URL', 'https://storage.example.test')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-key')
    vi.stubEnv('SUPABASE_STORAGE_BUCKET', 'media')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }))

    await createStorageDriver().put('abcdefghijklmnopqrstuvwxyz123456.webp', Buffer.from('webp'), 'image/webp')

    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      headers: expect.objectContaining({
        'Cache-Control': 'public, max-age=31536000, immutable',
      }),
    }))
    fetchMock.mockRestore()
  })
})
