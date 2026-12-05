import { BookingInputError, submitBooking } from '@/lib/customer/booking'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { PaymentInputError } from '@/lib/customer/payment-mutations'
import { proofByteLimit } from '@/lib/customer/payment-options'
import { boundedBody } from '@/lib/customer/payment-proof'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  if (!origin || (site && site !== 'same-origin') || origin !== new URL(request.url).origin) {
    return Response.json({ error: 'This reservation request could not be verified.' }, { status: 403 })
  }
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return Response.json({ error: 'Sign in to submit a reservation.' }, { status: 401 })
  const type = request.headers.get('content-type')
  if (!type?.startsWith('multipart/form-data;')) return Response.json({ error: 'Use the reservation form to submit your booking.' }, { status: 415 })
  let form: FormData
  try {
    const body = await boundedBody(request, proofByteLimit + 32 * 1024)
    if (!body) return Response.json({ error: 'Choose a proof image up to 4 MB.' }, { status: 413 })
    form = await new Response(new Uint8Array(body), { headers: { 'Content-Type': type } }).formData()
  } catch {
    return Response.json({ error: 'The request could not be read. Choose the image again and retry.' }, { status: 400 })
  }
  try {
    const id = await submitBooking({ customerId: identity.customerId, userId: identity.userId }, form)
    revalidateBookings()
    return Response.json({ id: String(id) }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof BookingInputError) return Response.json({ error: error.message }, { status: error.status })
    if (error instanceof PaymentInputError) return Response.json({ error: error.message }, { status: 400 })
    console.error('Reservation submission failed', error instanceof Error ? error.name : '')
    return Response.json({ error: 'Your reservation could not be submitted. Try again.' }, { status: 503 })
  }
}
