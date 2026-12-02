import { cache } from 'react'
import { customerDb } from '@/lib/customer/db'
import { mediaImage } from '@/lib/public-media-url'
import { photoCropSize, readFacilityCrop } from '@/lib/facility-photo-crop'
import { defaultWebsite, defaultWebsiteName, mapAreas, readWebsiteCopy, type PublicWebsite, type WebsiteMedia } from '@/lib/website-content'

type Published = { placement_type: string; map_area_key: string | null; storage_key: string; alt_text: string | null; map_crop: unknown }

const readWebsiteSettings = cache(async () => process.env.DATABASE_URL
  ? customerDb().resortSettings.findUnique({ where: { id: 1 }, select: { websiteCopy: true } }).catch(() => null)
  : null)

export const readPublicWebsiteName = cache(async () => {
  const settings = await readWebsiteSettings()
  return settings ? readWebsiteCopy(settings.websiteCopy).branding.heading : defaultWebsiteName
})

export async function websitePageTitle(section: string, separator = '·') {
  return `${section} ${separator} ${await readPublicWebsiteName()}`
}

export async function readPublicLogo() {
  if (!process.env.DATABASE_URL) return undefined
  const rows = await customerDb().$queryRaw<Pick<Published, 'storage_key'>[]>`
    SELECT storage_key FROM public.v_angeland_public_media WHERE placement_type = 'logo' ORDER BY display_order, id LIMIT 1
  `.catch(() => [])
  return mediaImage(rows[0]?.storage_key, null)?.url
}

export const readPublicWebsite = cache(async (): Promise<PublicWebsite> => {
  if (!process.env.DATABASE_URL) return defaultWebsite
  const [settings, rows] = await Promise.all([
    readWebsiteSettings(),
    customerDb().$queryRaw<Published[]>`
      SELECT media.placement_type, media.map_area_key, media.storage_key, media.alt_text, asset.facility_crop AS map_crop
      FROM public.v_angeland_public_media AS media
      LEFT JOIN public.tblmedia_assets AS asset ON media.placement_type = 'resort_map' AND asset.storage_key = media.storage_key
      WHERE media.placement_type IN ('logo', 'landing_hero', 'landing_gallery', 'resort_map', 'auth_slide')
      ORDER BY media.display_order, media.id`.catch(() => null),
  ])
  if (!rows) return { ...defaultWebsite, copy: readWebsiteCopy(settings?.websiteCopy) }
  const media: WebsiteMedia = { gallery: [], slides: [], maps: {} }
  for (const row of rows) {
    const image = mediaImage(row.storage_key, row.alt_text)
    if (!image) continue
    switch (row.placement_type) {
      case 'logo': media.logo ??= image; break
      case 'landing_hero': media.hero ??= image; break
      case 'landing_gallery': media.gallery.push(image); break
      case 'auth_slide': media.slides.push(image); break
      case 'resort_map': {
        const area = mapAreas.find(key => row.map_area_key === `pook-${key}`)
        if (area) media.maps[area] = { ...image, dimensions: photoCropSize(readFacilityCrop(row.map_crop)) }
        break
      }
    }
  }
  if (!settings?.websiteCopy && media.gallery.length === 0) media.gallery = defaultWebsite.gallery
  if (!settings?.websiteCopy && media.slides.length === 0) media.slides = defaultWebsite.slides
  return { ...media, copy: readWebsiteCopy(settings?.websiteCopy) }
})
