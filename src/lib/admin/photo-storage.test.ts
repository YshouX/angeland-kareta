import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readUploadedPhoto, storeUploadedPhotos } from './photo-storage'

const storage = vi.hoisted(() => ({
  from: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
}))

vi.mock('@supabase/server/core', () => ({
  createAdminClient: () => ({ storage }),
}))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('managed photo storage', () => {
  const prefix = 'facility-uploads/'
  const file = 'originals/sample.webp'
  const bytes = Buffer.from([1, 2, 3])
  const upload = { file, bytes, mime: 'image/webp' }

  it('saves private bucket objects under the same keys used to retrieve them', async () => {
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('SUPABASE_MEDIA_BUCKET', '')
    storage.from.mockReturnValue(storage)
    storage.upload.mockResolvedValue({ error: null })
    storage.download.mockResolvedValue({ data: new Blob([new Uint8Array(bytes)]), error: null })

    await storeUploadedPhotos('unused', prefix, [upload])
    expect(storage.from).toHaveBeenCalledWith('angeland-media')
    expect(storage.upload).toHaveBeenCalledWith(prefix + file, bytes, { contentType: 'image/webp', upsert: false })
    await expect(readUploadedPhoto('unused', prefix, file)).resolves.toEqual(bytes)
    expect(storage.download).toHaveBeenCalledWith(prefix + file, undefined, { cache: 'no-store' })
  })

  it('continues to serve photos originally saved on a writable filesystem', async () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('SUPABASE_MEDIA_BUCKET', '')
    const directory = await mkdtemp(join(tmpdir(), 'angeland-photos-'))
    try {
      await storeUploadedPhotos(directory, prefix, [upload])
      await expect(readUploadedPhoto(directory, prefix, file)).resolves.toEqual(bytes)
      vi.stubEnv('SUPABASE_MEDIA_BUCKET', 'private-test')
      storage.from.mockReturnValue(storage)
      storage.download.mockResolvedValue({ error: { statusCode: '404' } })
      await expect(readUploadedPhoto(directory, prefix, file)).resolves.toEqual(bytes)
      expect(storage.from).toHaveBeenCalledWith('private-test')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })
})
