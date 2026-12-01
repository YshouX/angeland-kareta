import { requireAdministrator } from '@/lib/admin/auth'
import { FacilityInputError } from '@/lib/admin/facility-fields'
import { editFacilityPhotos, readFacilityPhotoSource } from '@/lib/admin/facility-media'
import { PhotoUploadError, prepareFacilityPhoto, readManagedPhotoForm, readManagedPhotoUpload } from '@/lib/admin/facility-photo-image'
import { isSameOriginPhotoRequest } from '@/lib/admin/photo-request-origin'
import { revalidateFacilities } from '@/lib/admin/revalidate-facilities'
import { facilityId } from '@/lib/customer/facility-options'
import { readFacilityCrop, type FacilityCrop } from '@/lib/facility-photo-crop'

const error = (message: string, status: number) => Response.json({ error: message }, { status })
type Context = { params: Promise<{ facilityId: string }> }

export async function GET(request: Request, { params }: Context) {
  await requireAdministrator()
  const id = facilityId((await params).facilityId)
  const target = facilityId(new URL(request.url).searchParams.get('source'))
  const source = id && target && await readFacilityPhotoSource(id, target)
  if (!source) return error('The original image is unavailable. You can replace this photo.', 404)
  return new Response(new Uint8Array(source.bytes), { headers: {
    'Content-Type': source.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } })
}

export async function POST(request: Request, { params }: Context) {
  if (!isSameOriginPhotoRequest(request)) return error('Request origin is invalid.', 403)
  const actor = await requireAdministrator()
  const id = facilityId((await params).facilityId)
  if (!id) return error('Facility unavailable.', 404)
  try {
    const form = await readManagedPhotoForm(request)
    const revision = form.get('revision')
    if (typeof revision !== 'string' || !revision || revision.length > 100) return error('Reload the facility and try again.', 400)
    const type = form.get('operation')
    const target = facilityId(form.get('target'))
    const alt = form.get('alt') ?? ''
    if (type === 'upload' || type === 'crop' || type === 'description') {
      if (typeof alt !== 'string' || alt.length > 200 || alt.includes('\0')) {
        return error('Photo descriptions can be up to 200 characters.', 400)
      }
      if ((type !== 'upload' || form.has('target')) && !target) return error('Photo unavailable.', 400)
      if (type === 'description' && target) {
        await editFacilityPhotos(BigInt(actor.id), id, revision, { type, target, alt: alt.trim() })
      } else {
        const input = form.get('crop')
        let crop: FacilityCrop | null = null
        if (input !== null) {
          let value: unknown
          try { value = typeof input === 'string' ? JSON.parse(input) : null } catch { value = null }
          const parsed = readFacilityCrop(value)
          if (!parsed) return error('Reset the crop and try again.', 400)
          crop = parsed
        }
        const source = type === 'crop' && target ? await readFacilityPhotoSource(id, target) :
          await readManagedPhotoUpload(form.get('photo'))
        if (!source) return error('The original image is unavailable. You can replace this photo.', 404)
        const jpeg = await prepareFacilityPhoto(source, crop)
        await editFacilityPhotos(BigInt(actor.id), id, revision, { type: 'upload', replace: target, alt: alt.trim(), jpeg, crop, source })
      }
    } else if (type === 'remove' || type === 'cover') {
      if (!target) return error('Photo unavailable.', 400)
      await editFacilityPhotos(BigInt(actor.id), id, revision, { type, target })
    } else if (type === 'reorder') {
      const ids = form.getAll('ids').map(facilityId)
      if (ids.length > 100 || !ids.every(value => value !== undefined)) return error('Invalid photo order.', 400)
      await editFacilityPhotos(BigInt(actor.id), id, revision, { type, ids })
    } else return error('Choose a photo action.', 400)
  } catch (failure) {
    if (failure instanceof PhotoUploadError) return error(failure.message, failure.status)
    if (failure instanceof FacilityInputError) return error(failure.message, 409)
    console.error('Facility photo update failed', failure instanceof Error ? failure.name : '')
    return error('The photo change could not be saved. Try again.', 500)
  }
  revalidateFacilities(id.toString())
  return Response.json({ saved: true })
}
