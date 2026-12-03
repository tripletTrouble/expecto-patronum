import { randomBytes } from 'node:crypto'
import sharp, { type Metadata } from 'sharp'

import { prisma } from './prisma'
import { createStorageDriver, getMediaPublicUrlPrefix, isValidMediaKey } from './storage'

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024
export const MAX_OUTPUT_BYTES = 400 * 1024
export const MAX_IMAGE_SIDE = 1200
export const ACCEPTED_IMAGE_TYPES = ['jpeg', 'png', 'webp'] as const

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MediaValidationError'
  }
}

export async function processImage(input: Buffer) {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new MediaValidationError('Ukuran gambar maksimal 2 MB')

  const image = sharp(input, { failOn: 'error' })
  let metadata: Metadata
  try {
    metadata = await image.metadata()
  }
  catch {
    throw new MediaValidationError('Format gambar harus JPEG, PNG, atau WebP')
  }
  if (!metadata.format || !ACCEPTED_IMAGE_TYPES.includes(metadata.format as typeof ACCEPTED_IMAGE_TYPES[number])) {
    throw new MediaValidationError('Format gambar harus JPEG, PNG, atau WebP')
  }
  if (!metadata.width || !metadata.height) throw new MediaValidationError('Dimensi gambar tidak valid')

  const output = await image
    .rotate()
    .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ effort: 5, quality: 82 })
    .toBuffer()

  if (output.byteLength > MAX_OUTPUT_BYTES) throw new MediaValidationError('Ukuran hasil gambar terlalu besar')
  const outputMetadata = await sharp(output).metadata()
  if (!outputMetadata.width || !outputMetadata.height) throw new MediaValidationError('Dimensi gambar tidak valid')

  return { buffer: output, width: outputMetadata.width, height: outputMetadata.height }
}

export function createMediaKey() {
  return `${randomBytes(24).toString('base64url').slice(0, 32)}.webp`
}

export function extractMediaKeys(html: string) {
  const keys = new Set<string>()
  const prefix = getMediaPublicUrlPrefix()
  const pattern = /<img\b[^>]*\bsrc="([^"]+)"[^>]*>/gi
  for (const match of html.matchAll(pattern)) {
    const source = match[1]
    if (!source || !source.startsWith(prefix)) continue
    let key: string
    try {
      key = decodeURIComponent(source.slice(prefix.length))
    }
    catch {
      throw new MediaValidationError('URL gambar tidak valid')
    }
    if (!isValidMediaKey(key)) throw new MediaValidationError('URL gambar tidak valid')
    keys.add(key)
  }
  return [...keys]
}

export async function assertMediaOwnedByTeacher(teacherId: string, html: string) {
  const keys = extractMediaKeys(html)
  if (keys.length === 0) return
  const media = await prisma.media.findMany({
    where: { teacherId, storageKey: { in: keys } },
    select: { storageKey: true },
  })
  if (media.length !== keys.length) throw new MediaValidationError('Gambar tidak ditemukan')
}

export async function storeProcessedImage(teacherId: string, input: Buffer) {
  const processed = await processImage(input)
  const key = createMediaKey()
  const storage = createStorageDriver()
  await storage.put(key, processed.buffer, 'image/webp')
  const media = await prisma.media.create({
    data: { teacherId, storageKey: key, mime: 'image/webp', sizeBytes: processed.buffer.byteLength, width: processed.width, height: processed.height },
    select: { id: true, storageKey: true, sizeBytes: true, width: true, height: true },
  })
  return { ...media, url: storage.getPublicUrl(key) }
}
