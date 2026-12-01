import { createHash, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { readFacilityCrop, type FacilityCrop } from '@/lib/facility-photo-crop'
import { mediaImage, websiteUploadPrefix } from '@/lib/public-media-url'
import { isMapArea, readWebsiteCopy, websitePhotoLimit, websitePlacement, websiteScopes, type CopySection, type WebsiteCopy, type WebsiteScope } from '@/lib/website-content'
import { publicSettingsDefaults } from './settings-fields'
import { readStoredPhotoSource } from './facility-media'
import type { FacilityPhotoSource } from './facility-photo-image'
import { storeManagedPhoto } from './managed-photo-storage'

export class WebsiteInputError extends Error {}
type ReadDb = Pick<Prisma.TransactionClient, 'mediaPlacement' | 'resortSettings'>
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function websiteMediaDirectory() {
  return resolve(/* turbopackIgnore: true */ process.env.WEBSITE_MEDIA_DIR || './uploads/website-photos')
}

function scopeWhere(scope: WebsiteScope) {
  return isMapArea(scope) ? { placementType: 'resort_map', mapAreaKey: `pook-${scope}`, facilityId: null }
    : { placementType: websitePlacement[scope], mapAreaKey: null, facilityId: null }
}

function placements(db: ReadDb, scopes: readonly WebsiteScope[]) {
  return db.mediaPlacement.findMany({
    where: { OR: scopes.map(scopeWhere) }, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    select: { id: true, placementType: true, mapAreaKey: true, displayOrder: true, publishedAltText: true, draftAssetId: true,
      publishedAsset: { select: { storageKey: true, mimeType: true, facilityCrop: true } } },
  })
}

function photoRevision(rows: Awaited<ReturnType<typeof placements>>) {
  return digest(rows.map(row => [String(row.id), row.displayOrder, row.publishedAltText,
    row.publishedAsset?.storageKey, row.draftAssetId?.toString()]))
}

function photoSnapshot(rows: Awaited<ReturnType<typeof placements>>) {
  return { revision: photoRevision(rows), photos: rows.flatMap(row => row.publishedAsset ? [{
    id: String(row.id), alt: row.publishedAltText ?? '', image: mediaImage(row.publishedAsset.storageKey, row.publishedAltText),
    crop: readFacilityCrop(row.publishedAsset.facilityCrop), isCover: false,
  }] : []) }
}

export type WebsiteGalleries = Record<WebsiteScope, ReturnType<typeof photoSnapshot>>

export async function readWebsiteGalleries(): Promise<WebsiteGalleries> {
  const rows = await placements(customerDb(), websiteScopes)
  return Object.fromEntries(websiteScopes.map(scope => {
    const { placementType, mapAreaKey } = scopeWhere(scope)
    return [scope, photoSnapshot(rows.filter(row => row.placementType === placementType && row.mapAreaKey === mapAreaKey))]
  })) as WebsiteGalleries
}

export async function readWebsitePhotoSource(scope: WebsiteScope, target: bigint) {
  const row = await customerDb().mediaPlacement.findFirst({
    where: { ...scopeWhere(scope), id: target },
    select: { publishedAsset: { select: { storageKey: true, mimeType: true, facilityCrop: true } } },
  })
  return row?.publishedAsset ? readStoredPhotoSource(row.publishedAsset, websiteMediaDirectory(), websiteUploadPrefix) : null
}

export async function readAdminWebsiteCopy(db: ReadDb = customerDb()) {
  const settings = await db.resortSettings.findUnique({ where: { id: 1 }, select: { websiteCopy: true } })
  const copy = readWebsiteCopy(settings?.websiteCopy)
  return { copy, revisions: { branding: digest(copy.branding), landing: digest(copy.landing), gallery: digest(copy.gallery), location: digest(copy.location) } }
}

async function lockWebsite(db: Prisma.TransactionClient, actor: bigint) {
  await db.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(11062, 1)`
}

function announcePublication(db: Prisma.TransactionClient) {
  return db.$executeRaw`SELECT pg_notify('angeland_website', '')`
}

export async function saveWebsiteCopy(actor: bigint, revision: string, section: CopySection, values: WebsiteCopy[CopySection]) {
  return customerDb().$transaction(async db => {
    await lockWebsite(db, actor)
    const { copy, revisions } = await readAdminWebsiteCopy(db)
    if (revisions[section] !== revision) throw new WebsiteInputError('This section changed in another session. Reload the page and review the published version.')
    if (digest(values) === revision) return
    const websiteCopy = { ...copy, [section]: values }
    await db.resortSettings.upsert({ where: { id: 1 },
      create: { id: 1, publicName: publicSettingsDefaults.publicName, websiteCopy, updatedBy: actor },
      update: { websiteCopy, updatedBy: actor },
      select: { id: true },
    })
    await announcePublication(db)
  })
}

type Edit = { type: 'upload'; replace?: bigint; alt: string; bytes: Buffer; crop: FacilityCrop | null; source: FacilityPhotoSource }
  | { type: 'remove'; target: bigint }
  | { type: 'description'; target: bigint; alt: string }
  | { type: 'reorder'; ids: bigint[] }

export async function editWebsitePhotos(actor: bigint, scope: WebsiteScope, revision: string, edit: Edit) {
  await customerDb().$transaction(async db => {
    await lockWebsite(db, actor)
    const rows = await placements(db, [scope])
    if (photoRevision(rows) !== revision) throw new WebsiteInputError('The gallery changed. Reload it and try again.')
    const photos = rows.filter(row => row.publishedAsset)
    const stamp = { updatedBy: actor, updatedAt: new Date() }
    if (edit.type === 'reorder') {
      if (edit.ids.length !== photos.length || new Set(edit.ids).size !== photos.length || !edit.ids.every(id => photos.some(photo => photo.id === id))) {
        throw new WebsiteInputError('The photo order does not match this gallery.')
      }
      await db.$executeRaw`SET CONSTRAINTS public.uq_media_placement_order DEFERRED`
      for (const [index, id] of edit.ids.entries()) {
        if (photos[index].id !== id) await db.mediaPlacement.update({ where: { id }, data: { displayOrder: photos[index].displayOrder, ...stamp } })
      }
    } else if (edit.type === 'remove' || edit.type === 'description') {
      if (!photos.some(row => row.id === edit.target)) throw new WebsiteInputError('This photo is unavailable.')
      await db.mediaPlacement.update({ where: { id: edit.target }, data: edit.type === 'description' ? { publishedAltText: edit.alt, ...stamp }
        : { publishedAssetId: null, publishedAltText: null, ...stamp } })
    } else {
      if (edit.replace ? !photos.some(row => row.id === edit.replace) : photos.length >= websitePhotoLimit[scope]) {
        throw new WebsiteInputError('Choose an existing photo to replace or remove a photo before adding one.')
      }
      const png = scope === 'branding'
      const filename = randomUUID() + (png ? '.png' : '.jpg')
      const original = await storeManagedPhoto(db, websiteMediaDirectory(), websiteUploadPrefix, filename, edit.bytes, edit.source)
      const asset = await db.mediaAsset.create({ data: { storageKey: websiteUploadPrefix + filename, mimeType: png ? 'image/png' : 'image/jpeg', uploadedBy: actor,
        facilityCrop: { ...edit.crop, original, mime: edit.source.mime } }, select: { id: true } })
      const data = { publishedAssetId: asset.id, publishedAltText: edit.alt, ...stamp }
      const target = edit.replace ?? (websitePhotoLimit[scope] === 1 ? rows[0]?.id : undefined)
      if (target) await db.mediaPlacement.update({ where: { id: target }, data })
      else {
        const displayOrder = isMapArea(scope) ? await nextMapOrder(db) : (rows.at(-1)?.displayOrder ?? -1) + 1
        await db.mediaPlacement.create({ data: { ...scopeWhere(scope), ...data, displayOrder }, select: { id: true } })
      }
    }
    await announcePublication(db)
  })
}

async function nextMapOrder(db: ReadDb) {
  const last = await db.mediaPlacement.findFirst({ where: { placementType: 'resort_map' }, orderBy: { displayOrder: 'desc' }, select: { displayOrder: true } })
  return (last?.displayOrder ?? -1) + 1
}
