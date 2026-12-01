import { facilityMediaDirectory } from '@/lib/admin/facility-media'
import { readManagedPhoto } from '@/lib/admin/managed-photo-storage'
import { customerDb } from '@/lib/customer/db'
import { facilityPhotoFilename, facilityUploadPrefix } from '@/lib/public-media-url'

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  if (!facilityPhotoFilename.test(file)) return new Response(null, { status: 404 })
  const asset = await customerDb().mediaAsset.findFirst({
    where: { storageKey: facilityUploadPrefix + file, mimeType: 'image/jpeg',
      publishedPlacements: { some: { placementType: 'facility_photo' } } },
    select: { id: true },
  })
  if (!asset) return new Response(null, { status: 404 })
  const bytes = await readManagedPhoto(facilityMediaDirectory(), facilityUploadPrefix, file)
  if (!bytes) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff',
  } })
}
