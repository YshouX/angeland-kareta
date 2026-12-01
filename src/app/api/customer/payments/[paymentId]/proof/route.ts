import { canUse, getWorkspaceActor } from '@/lib/admin/staff-auth'
import { customerDb } from '@/lib/customer/db'
import { facilityId } from '@/lib/customer/facility-options'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { manualSource, paymentOwner } from '@/lib/customer/payments'

export async function GET(request: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  const id = facilityId((await params).paymentId)
  const cache = { 'Cache-Control': 'private, no-store' }
  const unavailable = () => new Response(null, { status: 404, headers: cache })
  if (!id) return unavailable()
  const review = new URL(request.url).searchParams.get('review') === '1'
  let ownership
  if (review) {
    const actor = await getWorkspaceActor()
    if (!actor) return new Response(null, { status: 401, headers: cache })
    if ((!actor.administrator && actor.temporary) || !canUse(actor, 'payments.review')) return unavailable()
    ownership = { verificationSource: manualSource }
  } else {
    const identity = await getCustomerIdentity()
    if (!identity?.customerId) return unavailable()
    ownership = paymentOwner(BigInt(identity.customerId))
  }
  const proof = await customerDb().paymentProof.findFirst({
    where: { paymentId: id, payment: ownership }, select: { image: true },
  })
  if (!proof) return unavailable()
  return new Response(new Uint8Array(proof.image), { headers: { ...cache, 'Content-Type': 'image/jpeg',
    'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="payment-proof.jpg"',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin',
  } })
}
