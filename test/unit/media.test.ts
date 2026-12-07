import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import sharp from 'sharp'

import { MAX_OUTPUT_BYTES, assertMediaOwnedByTeacher, extractMediaKeys, processImage } from '../../server/utils/media'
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

  it('extracts only valid local media keys', () => {
    expect(extractMediaKeys('<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp">')).toEqual(['abcdefghijklmnopqrstuvwxyz123456.webp'])
    expect(() => extractMediaKeys('<img src="/api/media/../../secret.webp">')).toThrow('URL gambar tidak valid')
    expect(extractMediaKeys('<img src="https://example.test/image.webp">')).toEqual([])
  })

  it('rejects media references owned by another teacher', async () => {
    mediaFindMany.mockResolvedValue([])
    await expect(assertMediaOwnedByTeacher('teacher-1', '<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp">')).rejects.toThrow('Gambar tidak ditemukan')
    expect(mediaFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { teacherId: 'teacher-1', storageKey: { in: ['abcdefghijklmnopqrstuvwxyz123456.webp'] } } }))
  })

  it('stores and retrieves media with the local driver', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'expecto-media-'))
    try {
      vi.stubEnv('STORAGE_DRIVER', 'local')
      vi.stubEnv('MEDIA_DIRECTORY', directory)
      const storage = createStorageDriver()
      const key = 'abcdefghijklmnopqrstuvwxyz123456.webp'
      await storage.put(key, Buffer.from('webp'), 'image/webp')

      await expect(storage.get(key)).resolves.toEqual(Buffer.from('webp'))
      expect(storage.getPublicUrl(key)).toBe(`/api/media/${key}`)
      await expect(storage.get('../secret.webp')).resolves.toBeNull()
    }
    finally {
      await rm(directory, { recursive: true, force: true })
    }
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
