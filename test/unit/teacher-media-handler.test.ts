import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getHeader, readMultipartFormData, requireRole, enforceRateLimit, storeProcessedImage } = vi.hoisted(() => ({
  getHeader: vi.fn(),
  readMultipartFormData: vi.fn(),
  requireRole: vi.fn(),
  enforceRateLimit: vi.fn(),
  storeProcessedImage: vi.fn(),
}))

vi.mock('h3', () => ({ getHeader, readMultipartFormData }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/rate-limit', () => ({
  enforceRateLimit,
  RateLimitExceededError: class extends Error {},
  RateLimitUnavailableError: class extends Error {},
}))
vi.mock('../../server/utils/media', () => ({
  MAX_UPLOAD_BYTES: 2 * 1024 * 1024,
  MediaValidationError: class extends Error {},
  storeProcessedImage,
}))

describe('teacher media endpoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    requireRole.mockResolvedValue({ id: 'teacher-1', email: 'teacher@example.com', role: 'TEACHER', status: 'APPROVED' })
    getHeader.mockReturnValue('0')
    readMultipartFormData.mockResolvedValue([{ name: 'file', filename: 'image.png', type: 'image/png', data: Buffer.from('image') }])
    enforceRateLimit.mockResolvedValue(undefined)
    storeProcessedImage.mockResolvedValue({ storageKey: 'abcdefghijklmnopqrstuvwxyz123456.webp' })
  })

  it('rejects non-teachers before reading an upload', async () => {
    requireRole.mockRejectedValue({ statusCode: 403 })
    const handler = (await import('../../server/api/teacher/media.post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 403 })
    expect(requireRole).toHaveBeenCalledWith(expect.anything(), ['TEACHER'])
    expect(readMultipartFormData).not.toHaveBeenCalled()
    expect(storeProcessedImage).not.toHaveBeenCalled()
  })

  it('rejects an oversized request before parsing multipart data', async () => {
    getHeader.mockReturnValue(String(2 * 1024 * 1024 + 64 * 1024 + 1))
    const handler = (await import('../../server/api/teacher/media.post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 413 })
    expect(readMultipartFormData).not.toHaveBeenCalled()
  })

  it('rejects an oversized multipart file body before processing', async () => {
    readMultipartFormData.mockResolvedValue([{ name: 'file', filename: 'image.png', type: 'image/png', data: Buffer.alloc(2 * 1024 * 1024 + 1) }])
    const handler = (await import('../../server/api/teacher/media.post')).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 413 })
    expect(storeProcessedImage).not.toHaveBeenCalled()
  })

  it('passes an accepted upload to server-side media processing', async () => {
    const handler = (await import('../../server/api/teacher/media.post')).default

    await expect(handler({} as never)).resolves.toMatchObject({ storageKey: 'abcdefghijklmnopqrstuvwxyz123456.webp' })
    expect(storeProcessedImage).toHaveBeenCalledWith('teacher-1', Buffer.from('image'))
  })
})
