import { beforeEach, describe, expect, it, vi } from 'vitest'

import sharp from 'sharp'

import { MAX_OUTPUT_BYTES, processImage } from '../../server/utils/media'

const { mediaFindMany } = vi.hoisted(() => ({ mediaFindMany: vi.fn() }))
vi.mock('../../server/utils/prisma', () => ({ prisma: { media: { findMany: mediaFindMany } } }))

describe('media processing', () => {
  beforeEach(() => vi.clearAllMocks())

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
})
