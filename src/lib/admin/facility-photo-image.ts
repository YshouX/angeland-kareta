import { uploadImagePipeline } from '@/lib/image-upload'
import {
  cropPixels, facilityPhotoAspect, facilityPhotoFormats, facilityPhotoLimit, facilityPhotoPixels,
  initialPhotoSelection, rotatedPhotoSize, validSelection, type FacilityCrop, type PhotoAspect,
} from '@/lib/facility-photo-crop'

export type FacilityPhotoMime = keyof typeof facilityPhotoFormats
export type FacilityPhotoSource = { bytes: Buffer; mime: FacilityPhotoMime; original?: string }

export function isFacilityPhotoMime(value: string): value is FacilityPhotoMime {
  return Object.hasOwn(facilityPhotoFormats, value)
}

export async function prepareFacilityPhoto(source: FacilityPhotoSource, crop: FacilityCrop | null, legacyAspect: PhotoAspect = facilityPhotoAspect, transparent = false) {
  try {
    const pipeline = uploadImagePipeline(source.bytes)
    const { format, autoOrient, pages } = await pipeline.metadata()
    if (!autoOrient?.width || !autoOrient.height || autoOrient.width * autoOrient.height > facilityPhotoPixels || (pages ?? 1) !== 1 ||
        format !== (source.mime === 'image/jpeg' ? 'jpeg' : facilityPhotoFormats[source.mime])) return null
    if (crop && 'box' in crop && !validSelection(crop, rotatedPhotoSize(autoOrient, crop.rotation))) return null
    const { box, rotation } = initialPhotoSelection(autoOrient, crop, legacyAspect)
    const region = cropPixels(box, rotatedPhotoSize(autoOrient, rotation))

    let scale = 1
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const oriented = uploadImagePipeline(source.bytes).autoOrient()
      if (rotation) oriented.rotate(rotation)
      const extracted = oriented.extract(region)
      if (scale < 1) {
        extracted.resize({ width: Math.max(1, Math.floor(region.width * scale)), height: Math.max(1, Math.floor(region.height * scale)),
          fit: 'inside', withoutEnlargement: true })
      }
      const encoded = await (transparent ? extracted.png() : extracted.flatten({ background: '#ffffff' }).jpeg({ quality: 90 })).toBuffer()
      if (encoded.length <= facilityPhotoLimit) return encoded
      scale *= Math.min(.88, Math.sqrt(facilityPhotoLimit / encoded.length) * .9)
    }
    return null
  } catch {
    return null
  }
}
