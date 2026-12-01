import { createAdminClient } from '@supabase/server/core'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

type Upload = { file: string; bytes: Buffer; mime: string }

function mediaBucket() {
  const name = process.env.SUPABASE_MEDIA_BUCKET?.trim() || (process.env.VERCEL === '1' ? 'angeland-media' : undefined)
  return name ? createAdminClient().storage.from(name) : undefined
}

export async function readUploadedPhoto(directory: string, prefix: string, file: string) {
  const bucket = mediaBucket()
  if (bucket) {
    const { data, error } = await bucket.download(prefix + file, undefined, { cache: 'no-store' })
    if (!error) return Buffer.from(await data.arrayBuffer())
    const missing = error.statusCode === '404' || (error.statusCode === '400' && error.message === 'Object not found')
    if (!missing) {
      throw new Error('Photo storage could not be read', { cause: error })
    }
  }
  // A shared filesystem can still contain photos created before Storage was enabled.
  return readFile(resolve(directory, file)).catch(() => null)
}

export async function storeUploadedPhotos(directory: string, prefix: string, files: Upload[]) {
  const bucket = mediaBucket()
  for (const { file, bytes, mime } of files) {
    if (bucket) {
      const { error } = await bucket.upload(prefix + file, bytes, { contentType: mime, upsert: false })
      if (error) throw new Error('Photo storage write failed', { cause: error })
    } else {
      const path = resolve(directory, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, bytes, { flag: 'wx' })
    }
  }
}
