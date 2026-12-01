import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { facilityPhotoFormats } from '@/lib/facility-photo-crop'
import type { FacilityPhotoSource } from './facility-photo-image'

const postgresStorage = () => process.env.VERCEL === '1' || process.env.PUBLIC_MEDIA_STORAGE === 'postgres'

export async function readManagedPhoto(directory: string, prefix: string, path: string) {
  if (postgresStorage()) {
    const row = await customerDb().publicMediaObject.findUnique({
      where: { storageKey: prefix + path },
      select: { bytes: true },
    })
    if (row) return Buffer.from(row.bytes)
    if (process.env.VERCEL === '1') return null
  }
  return readFile(resolve(directory, path)).catch(() => null)
}

export async function storeManagedPhoto(db: Prisma.TransactionClient, directory: string, prefix: string,
  filename: string, bytes: Buffer, source: FacilityPhotoSource) {
  const original = source.original ?? randomUUID() + '.' + facilityPhotoFormats[source.mime]
  const originalPath = 'originals/' + original
  if (postgresStorage()) {
    await db.publicMediaObject.createMany({
      data: [{ storageKey: prefix + originalPath, bytes: new Uint8Array(source.bytes) }],
      skipDuplicates: true,
    })
    await db.publicMediaObject.create({ data: { storageKey: prefix + filename, bytes: new Uint8Array(bytes) } })
  } else {
    await mkdir(resolve(directory, 'originals'), { recursive: true })
    if (!source.original) await writeFile(resolve(directory, originalPath), source.bytes, { flag: 'wx' })
    await writeFile(resolve(directory, filename), bytes, { flag: 'wx' })
  }
  return original
}
