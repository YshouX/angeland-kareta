import { readManagedPhoto } from '@/lib/admin/managed-photo-storage'
import { websiteMediaDirectory } from '@/lib/admin/website'
import { customerDb } from '@/lib/customer/db'
import { websitePhotoFilename, websiteUploadPrefix } from '@/lib/public-media-url'

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params
  if (!websitePhotoFilename.test(file)) return new Response(null, { status: 404 })
  const mimeType = file.endsWith('.png') ? 'image/png' : 'image/jpeg'
  const asset = await customerDb().mediaAsset.findFirst({ where: {
    storageKey: websiteUploadPrefix + file, mimeType, publishedPlacements: { some: { facilityId: null } },
  }, select: { id: true } })
  const bytes = asset && await readManagedPhoto(websiteMediaDirectory(), websiteUploadPrefix, file)
  if (!bytes) return new Response(null, { status: 404 })
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': mimeType, 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff',
  } })
}
