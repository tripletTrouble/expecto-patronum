import { describe, expect, it } from 'vitest'

import { uploadImage, type ImageUploadState } from '../../app/components/editor/image-upload'

describe('image upload validation', () => {
  it('reports an unsupported image type in the upload state', async () => {
    const state: ImageUploadState = { progress: 42, error: 'previous error' }

    await expect(uploadImage(new File(['text'], 'note.txt', { type: 'text/plain' }), state)).rejects.toThrow('Format gambar')
    expect(state).toEqual({ progress: 0, error: 'Format gambar harus JPEG, PNG, atau WebP.' })
  })

  it('reports an oversized image in the upload state', async () => {
    const state: ImageUploadState = { progress: 42, error: 'previous error' }
    const file = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })

    await expect(uploadImage(file, state)).rejects.toThrow('Ukuran gambar')
    expect(state).toEqual({ progress: 0, error: 'Ukuran gambar maksimal 2 MB.' })
  })
})
