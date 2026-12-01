import { adminDatabase } from './database'
import { mediaImage } from '@/lib/public-media-url'

export type AdminBranding = { parkName?: string; logoSrc?: string }

export async function readAdminBranding(): Promise<AdminBranding> {
  const { rows: [branding] } = await adminDatabase().query<{ name: string | null; key: string | null }>(`
    SELECT (SELECT public_name FROM public.tblresort_settings WHERE id = 1) AS name,
      (SELECT storage_key FROM public.v_angeland_public_media
        WHERE placement_type = 'logo' ORDER BY display_order, id LIMIT 1) AS key
  `)
  const result: AdminBranding = { parkName: branding?.name ?? undefined }
  result.logoSrc = mediaImage(branding?.key, null)?.url
  return result
}
