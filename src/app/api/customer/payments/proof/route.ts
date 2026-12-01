import { getCustomerIdentity } from '@/lib/customer/identity'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { proofByteLimit } from '@/lib/customer/payment-options'
import { PaymentInputError, submitPaymentProof } from '@/lib/customer/payment-mutations'
import { boundedBody } from '@/lib/customer/payment-proof'
import { paymentOrigin } from '@/lib/customer/paymongo'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  if (!origin || (site && site !== 'same-origin') || (origin !== new URL(request.url).origin && origin !== paymentOrigin())) {
    return Response.json({ error: 'We couldn’t accept this upload. Reopen the payment form and try again.' }, { status: 403 })
  }
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return Response.json({ error: 'Sign in to send proof of payment.' }, { status: 401 })
  const type = request.headers.get('content-type')
  if (!type?.startsWith('multipart/form-data;')) return Response.json({ error: 'Choose an image of your receipt or screenshot.' }, { status: 415 })

  let form: FormData
  try {
    const body = await boundedBody(request, proofByteLimit + 32 * 1024)
    if (!body) return Response.json({ error: 'Choose an image up to 4 MB.' }, { status: 413 })
    form = await new Response(new Uint8Array(body), { headers: { 'Content-Type': type } }).formData()
  } catch {
    return Response.json({ error: 'The upload could not be read. Choose the image again.' }, { status: 400 })
  }
  try {
    const id = await submitPaymentProof({ customerId: identity.customerId, userId: identity.userId }, form)
    revalidateBookings()
    return Response.json({ id }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof PaymentInputError) return Response.json({ error: error.message }, { status: 400 })
    console.error('Payment proof submission failed', error instanceof Error ? error.name : '')
    return Response.json({ error: 'We couldn’t send your proof of payment. Try again in a moment.' }, { status: 503 })
  }
}
