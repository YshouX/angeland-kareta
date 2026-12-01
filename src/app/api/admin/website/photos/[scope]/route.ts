import { requireAdministrator } from '@/lib/admin/auth'
import { isFacilityPhotoMime, prepareFacilityPhoto } from '@/lib/admin/facility-photo-image'
import { isSameOriginPhotoRequest } from '@/lib/admin/photo-request-origin'
import { revalidateWebsite } from '@/lib/admin/revalidate-website'
import { editWebsitePhotos, readWebsitePhotoSource, WebsiteInputError } from '@/lib/admin/website'
import { facilityId } from '@/lib/customer/facility-options'
import { facilityPhotoLimit, readFacilityCrop, type FacilityCrop } from '@/lib/facility-photo-crop'
import { boundedBody } from '@/lib/image-upload'
import { isMapArea, websiteAspect, websiteScopes, type WebsiteScope } from '@/lib/website-content'

type Context = { params: Promise<{ scope: string }> }
const error = (message: string, status: number) => Response.json({ error: message }, { status })
const isScope = (value: string): value is WebsiteScope => (websiteScopes as string[]).includes(value)

export async function GET(request: Request, { params }: Context) {
  await requireAdministrator()
  const { scope } = await params
  const target = facilityId(new URL(request.url).searchParams.get('source'))
  const source = isScope(scope) && target && await readWebsitePhotoSource(scope, target)
  if (!source) return error('The original image is unavailable. Choose a replacement photo.', 404)
  return new Response(new Uint8Array(source.bytes), { headers: {
    'Content-Type': source.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } })
}

export async function POST(request: Request, { params }: Context) {
  if (!isSameOriginPhotoRequest(request)) return error('Request origin is invalid.', 403)
  const { id } = await requireAdministrator()
  const { scope } = await params
  if (!isScope(scope)) return error('Photo section unavailable.', 404)
  const actor = BigInt(id)
  try {
    const type = request.headers.get('content-type') ?? ''
    if (!type.startsWith('multipart/form-data;')) return error('Invalid photo form.', 400)
    const body = await boundedBody(request, facilityPhotoLimit + 32 * 1024)
    if (!body) return error('Choose a photo that is 4 MB or smaller.', 413)
    const form = await new Response(new Uint8Array(body), { headers: { 'Content-Type': type } }).formData().catch(() => null)
    const revision = form?.get('revision')
    if (!form || typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) return error('Reload the gallery and try again.', 400)
    const operation = form.get('operation')
    const target = facilityId(form.get('target'))
    if (form.has('target') && !target) return error('Photo unavailable.', 400)
    const description = form.get('alt') ?? ''
    if (typeof description !== 'string' || description.length > 200 || /\p{Cc}/u.test(description)) return error('Enter a description of up to 200 characters.', 400)
    const alt = description.trim() || (scope === 'branding' ? 'Angeland Kareta Falls Nature Park logo' : isMapArea(scope) ? `Map of Pook ${scope}` : '')
    if (operation === 'remove' && target) await editWebsitePhotos(actor, scope, revision, { type: 'remove', target })
    else if (operation === 'description' && target) await editWebsitePhotos(actor, scope, revision, { type: 'description', target, alt })
    else if (operation === 'reorder') {
      const ids = form.getAll('ids').map(facilityId)
      if (ids.length > 24 || !ids.every(value => value !== undefined)) return error('Invalid photo order.', 400)
      await editWebsitePhotos(actor, scope, revision, { type: 'reorder', ids })
    } else if (operation === 'upload' || operation === 'crop' && target) {
      const input = form.get('crop')
      let crop: FacilityCrop | null = null
      if (input !== null) {
        let value: unknown
        try { value = typeof input === 'string' ? JSON.parse(input) : null } catch { value = null }
        const parsed = readFacilityCrop(value)
        if (!parsed) return error('Reset the crop and try again.', 400)
        crop = parsed
      }
      const file = form.get('photo')
      const source = operation === 'crop' && target ? await readWebsitePhotoSource(scope, target) :
        file instanceof File && file.size > 0 && file.size <= facilityPhotoLimit && isFacilityPhotoMime(file.type)
          ? { bytes: Buffer.from(await file.arrayBuffer()), mime: file.type } : null
      if (!source && operation === 'crop') return error('The original image is unavailable. Choose a replacement photo.', 404)
      const bytes = source && await prepareFacilityPhoto(source, crop, websiteAspect(scope), scope === 'branding')
      if (!source || !bytes) return error('Choose a valid JPG, PNG, or WebP up to 4 MB and 25 megapixels.', 400)
      await editWebsitePhotos(actor, scope, revision, { type: 'upload', replace: target, alt, bytes, crop, source })
    } else return error('Choose a photo action.', 400)
  } catch (failure) {
    if (failure instanceof WebsiteInputError) return error(failure.message, 409)
    console.error('Website photo update failed', failure instanceof Error ? failure.name : '')
    return error('The photo change could not be saved. Try again.', 500)
  }
  revalidateWebsite()
  return Response.json({ saved: true })
}
