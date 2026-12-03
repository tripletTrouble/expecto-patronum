import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export interface StorageDriver {
  put(key: string, buffer: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer | null>
  getPublicUrl(key: string): string
}

const keyPattern = /^[A-Za-z0-9_-]{32}\.webp$/

export function isValidMediaKey(key: string) {
  return keyPattern.test(key)
}

function getStorageConfig() {
  return {
    driver: process.env.STORAGE_DRIVER ?? 'local',
    directory: resolve(process.cwd(), process.env.MEDIA_DIRECTORY ?? '.data/media'),
    publicPrefix: process.env.MEDIA_PUBLIC_URL_PREFIX ?? '/api/media/',
    supabaseUrl: process.env.SUPABASE_URL ?? '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    bucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'media',
  }
}

class LocalStorageDriver implements StorageDriver {
  constructor(private readonly directory: string, private readonly publicPrefix: string) {}

  async put(key: string, buffer: Buffer) {
    if (!isValidMediaKey(key)) throw new Error('Invalid storage key')
    await mkdir(this.directory, { recursive: true })
    await writeFile(resolve(this.directory, key), buffer, { flag: 'wx' })
  }

  async get(key: string) {
    if (!isValidMediaKey(key)) return null
    try {
      return await readFile(resolve(this.directory, key))
    }
    catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  getPublicUrl(key: string) {
    return `${this.publicPrefix}${encodeURIComponent(key)}`
  }
}

class SupabaseStorageDriver implements StorageDriver {
  constructor(
    private readonly url: string,
    private readonly serviceRoleKey: string,
    private readonly bucket: string,
  ) {}

  async put(key: string, buffer: Buffer, contentType: string) {
    if (!this.url || !this.serviceRoleKey) throw new Error('Supabase storage is not configured')
    const response = await fetch(`${this.url}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.serviceRoleKey}`,
        'apikey': this.serviceRoleKey,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'x-upsert': 'false',
      },
      body: new Uint8Array(buffer),
    })
    if (!response.ok) throw new Error(`Storage upload failed with status ${response.status}`)
  }

  async get(_key: string): Promise<Buffer | null> {
    throw new Error('Supabase media is served from its public bucket URL')
  }

  getPublicUrl(key: string) {
    return `${this.url}/storage/v1/object/public/${encodeURIComponent(this.bucket)}/${encodeURIComponent(key)}`
  }
}

export function createStorageDriver(): StorageDriver {
  const config = getStorageConfig()
  if (config.driver === 'local') return new LocalStorageDriver(config.directory, config.publicPrefix)
  if (config.driver === 'supabase') return new SupabaseStorageDriver(config.supabaseUrl, config.serviceRoleKey, config.bucket)
  throw new Error('Unsupported storage driver')
}

export function getMediaPublicUrlPrefix() {
  const config = getStorageConfig()
  if (config.driver === 'supabase') return `${config.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/`
  return config.publicPrefix
}
