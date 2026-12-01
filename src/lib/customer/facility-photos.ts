import { adminDatabase } from '@/lib/admin/database'
import { mediaImage } from '@/lib/public-media-url'
import type { FacilityImage } from './facility-options'

export async function loadFacilityPhotos(ids: string[], coversOnly = false) {
  const photos = new Map<string, FacilityImage[]>()
  if (!ids.length) return photos
  try {
    const { rows } = await adminDatabase().query<{ facility_id: string; storage_key: string; alt_text: string; facility_cover: boolean }>(`
      SELECT ${coversOnly ? 'DISTINCT ON (media.facility_id)' : ''} media.facility_id::text, storage_key, alt_text, facility_cover
      FROM public.v_angeland_public_media media
      WHERE placement_type='facility_photo' AND media.facility_id=ANY($1::bigint[])
        AND mime_type IN ('image/jpeg','image/png','image/webp','image/avif','image/gif')
      ORDER BY media.facility_id, ${coversOnly ? 'facility_cover DESC,' : ''} display_order, id
    `, [ids])
    for (const row of rows) {
      const image = mediaImage(row.storage_key, row.alt_text?.trim())
      if (!image) continue
      const images = photos.get(row.facility_id) ?? []
      const duplicate = images.find(existing => existing.url === image.url)
      if (duplicate) {
        if (row.facility_cover) duplicate.isCover = true
        continue
      }
      images.push({ ...image, isCover: row.facility_cover })
      photos.set(row.facility_id, images)
    }
  } catch (error) {
    console.error('Published facility photos unavailable', error instanceof Error ? error.name : '')
  }
  return photos
}
