import { boundedBody, uploadImagePipeline } from '@/lib/image-upload'
import {
  cropPixels, facilityPhotoAspect, facilityPhotoFormats, facilityPhotoLimit, facilityPhotoPixels,
  initialPhotoSelection, rotatedPhotoSize, validSelection, type FacilityCrop, type PhotoAspect,
} from '@/lib/facility-photo-crop'

export type FacilityPhotoMime = keyof typeof facilityPhotoFormats
export type FacilityPhotoSource = { bytes: Buffer; mime: FacilityPhotoMime; original?: string }

export class PhotoUploadError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

export function isFacilityPhotoMime(value: string): value is FacilityPhotoMime {
  return Object.hasOwn(facilityPhotoFormats, value)
}

export async function readManagedPhotoForm(request: Request) {
  const type = request.headers.get('content-type') ?? ''
  if (!request.body || !type.startsWith('multipart/form-data;')) throw new PhotoUploadError('Open the photo editor and submit the photo again.')
  const body = await boundedBody(request, facilityPhotoLimit + 32 * 1024)
  if (!body) throw new PhotoUploadError('The upload request is too large. Choose one photo up to 4 MB.', 413)
  try {
    return await new Response(new Uint8Array(body), { headers: { 'Content-Type': type } }).formData()
  } catch {
    throw new PhotoUploadError('The photo form could not be read. Close and reopen the editor.')
  }
}

export async function readManagedPhotoUpload(file: FormDataEntryValue | null): Promise<FacilityPhotoSource> {
  if (!(file instanceof File) || !file.size) throw new PhotoUploadError('Choose a photo file to upload.')
  if (file.size > facilityPhotoLimit) throw new PhotoUploadError('Choose a photo that is 4 MB or smaller.', 413)
  if (!isFacilityPhotoMime(file.type)) throw new PhotoUploadError('Choose a JPG, PNG, or WebP image.')
  return { bytes: Buffer.from(await file.arrayBuffer()), mime: file.type }
}

const pixelLimitMessage = 'Choose a photo with 25 megapixels or fewer.'
const decodeMessage = 'The photo could not be opened. Export it as a new JPG, PNG, or WebP and try again.'

export async function prepareFacilityPhoto(source: FacilityPhotoSource, crop: FacilityCrop | null, legacyAspect: PhotoAspect = facilityPhotoAspect, transparent = false) {
  try {
    const pipeline = uploadImagePipeline(source.bytes)
    const { format, autoOrient, pages } = await pipeline.metadata()
    if (!autoOrient?.width || !autoOrient.height) throw new PhotoUploadError(decodeMessage)
    if (autoOrient.width * autoOrient.height > facilityPhotoPixels) throw new PhotoUploadError(pixelLimitMessage)
    if ((pages ?? 1) !== 1) throw new PhotoUploadError('Choose a still JPG, PNG, or WebP image.')
    if (format !== (source.mime === 'image/jpeg' ? 'jpeg' : facilityPhotoFormats[source.mime])) {
      throw new PhotoUploadError('The image format does not match its file type. Export it as JPG, PNG, or WebP.')
    }
    if (crop && 'box' in crop && !validSelection(crop, rotatedPhotoSize(autoOrient, crop.rotation))) {
      throw new PhotoUploadError('Reset the crop and try again.')
    }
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
    throw new PhotoUploadError('The saved image is too large. Choose a smaller crop or photo.', 413)
  } catch (error) {
    if (error instanceof PhotoUploadError) throw error
    if (error instanceof Error && error.message === 'Input image exceeds pixel limit') throw new PhotoUploadError(pixelLimitMessage)
    if (error instanceof Error && /input buffer contains unsupported image format|corrupt header|premature end|truncated|jpegload|pngload|webpload|VipsJpeg/i.test(error.message)) {
      throw new PhotoUploadError(decodeMessage)
    }
    console.error('Managed photo processing failed', error instanceof Error ? error.name : '')
    throw new PhotoUploadError('Photo processing is temporarily unavailable. Try again shortly.', 503)
  }
}
