import type { FacilityImage } from '@/lib/customer/facility-options'
import { bundledWebsiteImages } from '@/lib/website-content'
import { publicMediaBase } from './public-media-base'

export { publicMediaBase } from './public-media-base'
export const facilityUploadPrefix = 'facility-uploads/'
export const facilityPhotoFilename = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.jpg$/
export const websiteUploadPrefix = 'website-uploads/'
export const websitePhotoFilename = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\.(jpg|png)$/

export function mediaImage(key: string | null | undefined, alt: string | null | undefined): FacilityImage | null {
  if (!key) return null
  if (Object.hasOwn(bundledWebsiteImages, key)) return { url: bundledWebsiteImages[key], alt: alt ?? '' }
  if (key.startsWith(websiteUploadPrefix)) {
    const file = key.slice(websiteUploadPrefix.length)
    return websitePhotoFilename.test(file) ? { url: '/api/public/website-photos/' + file, alt: alt ?? '', fit: 'contain' } : null
  }
  if (key.startsWith(facilityUploadPrefix)) {
    const file = key.slice(facilityUploadPrefix.length)
    return facilityPhotoFilename.test(file) ? { url: '/api/public/facility-photos/' + file, alt: alt ?? '', fit: 'contain' } : null
  }
  const base = publicMediaBase()
  const parts = key.split('/')
  if (!base || parts.some(part => !part || part === '.' || part === '..')) return null
  const url = new URL(parts.map(encodeURIComponent).join('/'), base)
  return { url: url.href, alt: alt ?? '', optimize: base.protocol === 'https:' }
}
