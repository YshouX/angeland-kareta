import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { customerDb } from '@/lib/customer/db'
import { facilityPhotoFormats, facilityPhotoLimit, type FacilityCrop } from '@/lib/facility-photo-crop'
import { boundedBody } from '@/lib/image-upload'
import { facilityPhotoFilename, facilityUploadPrefix, mediaImage, websitePhotoFilename, websiteUploadPrefix } from '@/lib/public-media-url'
import { bundledWebsiteImages } from '@/lib/website-content'
import { FacilityInputError } from './facility-fields'
import { lockFacility, publishedFacilityPhotos } from './facility-management'
import { isFacilityPhotoMime, type FacilityPhotoSource } from './facility-photo-image'
import { readManagedPhoto, storeManagedPhoto } from './managed-photo-storage'

export function facilityMediaDirectory() {
  return resolve(/* turbopackIgnore: true */ process.env.FACILITY_MEDIA_DIR || './uploads/facility-photos')
}

export async function readFacilityPhotoSource(facilityId: bigint, target: bigint): Promise<FacilityPhotoSource | null> {
  const photo = await customerDb().mediaPlacement.findFirst({
    where: { ...publishedFacilityPhotos, facilityId, id: target },
    select: { publishedAsset: { select: { storageKey: true, mimeType: true, facilityCrop: true } } },
  })
  const asset = photo?.publishedAsset
  return asset ? readStoredPhotoSource(asset, facilityMediaDirectory(), facilityUploadPrefix) : null
}

export async function readStoredPhotoSource(asset: { storageKey: string; mimeType: string; facilityCrop: unknown }, directory: string, prefix: string): Promise<FacilityPhotoSource | null> {
  const metadata = asset.facilityCrop
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const { original, mime } = metadata as Record<string, unknown>
    if (typeof original !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.(jpg|png|webp)$/.test(original) ||
        typeof mime !== 'string' || !isFacilityPhotoMime(mime) || !original.endsWith('.' + facilityPhotoFormats[mime])) return null
    const bytes = await readManagedPhoto(directory, prefix, 'originals/' + original)
    return bytes?.length && bytes.length <= facilityPhotoLimit ? { bytes, mime, original } : null
  }
  const mime = asset.mimeType
  if (!isFacilityPhotoMime(mime)) return null
  if (asset.storageKey.startsWith(prefix)) {
    const filename = asset.storageKey.slice(prefix.length)
    const pattern = prefix === websiteUploadPrefix ? websitePhotoFilename : facilityPhotoFilename
    if (!pattern.test(filename)) return null
    const bytes = await readManagedPhoto(directory, prefix, filename)
    return bytes?.length && bytes.length <= facilityPhotoLimit ? { bytes, mime } : null
  }
  if (Object.hasOwn(bundledWebsiteImages, asset.storageKey)) {
    const filename = decodeURIComponent(bundledWebsiteImages[asset.storageKey]).slice(1)
    const bytes = await readFile(resolve(/* turbopackIgnore: true */ process.cwd(), 'public', filename)).catch(() => null)
    return bytes?.length && bytes.length <= facilityPhotoLimit ? { bytes, mime } : null
  }
  const image = mediaImage(asset.storageKey, null)
  if (!image?.url.startsWith('http')) return null
  // The URL comes from the published media catalog and the configured media base.
  const response = await fetch(image.url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (!response?.ok) return null
  const bytes = await boundedBody(response, facilityPhotoLimit).catch(() => null)
  return bytes?.length ? { bytes, mime } : null
}

type Edit =
  | { type: 'upload'; replace?: bigint; alt: string; jpeg: Buffer; crop: FacilityCrop | null; source: FacilityPhotoSource }
  | { type: 'remove' | 'cover'; target: bigint }
  | { type: 'description'; target: bigint; alt: string }
  | { type: 'reorder'; ids: bigint[] }

export async function editFacilityPhotos(actor: bigint, facilityId: bigint, revision: string, edit: Edit) {
  await customerDb().$transaction(async db => {
    await db.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
    const at = await lockFacility(db, facilityId, revision)
    const placements = await db.mediaPlacement.findMany({
      where: { facilityId, placementType: 'facility_photo' }, orderBy: { displayOrder: 'asc' },
      select: { id: true, displayOrder: true, publishedAssetId: true, facilityCover: true },
    })
    const photos = placements.filter(photo => photo.publishedAssetId !== null)
    const stamp = { updatedBy: actor, updatedAt: at }
    const explicitCover = photos.find(photo => photo.facilityCover)
    const cover = explicitCover ?? photos[0]
    if (edit.type === 'reorder') {
      if (edit.ids.length !== photos.length || new Set(edit.ids).size !== photos.length ||
          edit.ids.some(id => !photos.some(photo => photo.id === id))) {
        throw new FacilityInputError('The gallery changed. Reload before saving its order.')
      }
      if (!explicitCover && cover) {
        await db.mediaPlacement.update({ where: { id: cover.id }, data: { facilityCover: true, ...stamp } })
      }
      await db.$executeRaw`SET CONSTRAINTS public.uq_media_placement_order DEFERRED`
      for (const [index, id] of edit.ids.entries()) {
        if (photos[index].id === id) continue
        await db.mediaPlacement.update({ where: { id }, data: { displayOrder: photos[index].displayOrder, ...stamp } })
      }
    } else if (edit.type === 'remove' || edit.type === 'cover' || edit.type === 'description') {
      if (!photos.some(photo => photo.id === edit.target)) throw new FacilityInputError('Photo unavailable.')
      if (edit.type === 'description') {
        await db.mediaPlacement.update({ where: { id: edit.target }, data: { publishedAltText: edit.alt, ...stamp } })
      } else if (edit.type === 'cover') {
        if (explicitCover && explicitCover.id !== edit.target) {
          await db.mediaPlacement.update({ where: { id: explicitCover.id }, data: { facilityCover: false, ...stamp } })
        }
        await db.mediaPlacement.update({ where: { id: edit.target }, data: { facilityCover: true, ...stamp } })
      } else {
        // Retain the placement's audit history, drafts, and the stored original.
        await db.mediaPlacement.update({ where: { id: edit.target },
          data: { publishedAssetId: null, publishedAltText: null, facilityCover: false, ...stamp } })
        const next = photos.find(photo => photo.id !== edit.target)
        if (cover?.id === edit.target && next) {
          await db.mediaPlacement.update({ where: { id: next.id }, data: { facilityCover: true, ...stamp } })
        }
      }
    } else if (edit.type === 'upload') {
      if (edit.replace && !photos.some(photo => photo.id === edit.replace)) throw new FacilityInputError('Photo unavailable.')
      if (!edit.replace && photos.length >= 24) throw new FacilityInputError('A gallery can contain up to 24 photos.')
      const filename = randomUUID() + '.jpg'
      const original = await storeManagedPhoto(db, facilityMediaDirectory(), facilityUploadPrefix, filename, edit.jpeg, edit.source)
      const asset = await db.mediaAsset.create({
        data: { storageKey: facilityUploadPrefix + filename, mimeType: 'image/jpeg', uploadedBy: actor,
          facilityCrop: { ...edit.crop, original, mime: edit.source.mime } },
        select: { id: true },
      })
      const data = { publishedAssetId: asset.id, publishedAltText: edit.alt, ...stamp }
      if (edit.replace) await db.mediaPlacement.update({ where: { id: edit.replace }, data })
      else await db.mediaPlacement.create({ data: {
        ...data, facilityId, placementType: 'facility_photo', facilityCover: !cover,
        displayOrder: (placements.at(-1)?.displayOrder ?? -1) + 1,
      } })
    }
    await db.facility.update({ where: { id: facilityId }, data: { updatedAt: at } })
  })
}
