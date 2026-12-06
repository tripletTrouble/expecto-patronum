export type UploadedImage = {
  url: string
  alt: string
}

export type ImageUploadState = {
  progress: number
  error: string
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function imageError(message: string) {
  return new Error(message)
}

function validateFile(file: File) {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) throw imageError('Format gambar harus JPEG, PNG, atau WebP.')
  if (file.size > MAX_IMAGE_BYTES) throw imageError('Ukuran gambar maksimal 2 MB.')
}

export function uploadImage(file: File, state: ImageUploadState): Promise<UploadedImage> {
  state.progress = 0
  state.error = ''
  try {
    validateFile(file)
  }
  catch (error: unknown) {
    state.error = error instanceof Error ? error.message : 'Data gambar tidak valid.'
    return Promise.reject(error)
  }

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', '/api/teacher/media')
    request.responseType = 'json'
    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) state.progress = Math.round((event.loaded / event.total) * 100)
    })
    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300 && request.response?.url) {
        state.progress = 100
        resolve({ url: request.response.url, alt: '' })
        return
      }
      const message = request.status === 413
        ? 'Ukuran gambar maksimal 2 MB.'
        : request.status === 401 || request.status === 403
          ? 'Anda tidak memiliki izin untuk mengunggah gambar.'
          : 'Gambar gagal diunggah. Coba lagi.'
      state.error = message
      reject(imageError(message))
    })
    request.addEventListener('error', () => {
      state.error = 'Gambar gagal diunggah. Periksa koneksi Anda lalu coba lagi.'
      reject(imageError(state.error))
    })
    request.addEventListener('abort', () => {
      state.error = 'Unggahan gambar dibatalkan.'
      reject(imageError(state.error))
    })

    const data = new FormData()
    data.append('file', file)
    request.send(data)
  })
}
