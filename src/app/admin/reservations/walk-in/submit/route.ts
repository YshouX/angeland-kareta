import { revalidatePath } from 'next/cache'
import { canUse, getWorkspaceActor } from '@/lib/admin/staff-auth'
import { submitWalkIn } from '@/lib/admin/walk-in-booking'
import { BookingInputError } from '@/lib/customer/booking'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { PaymentInputError } from '@/lib/customer/payment-mutations'
import { proofByteLimit } from '@/lib/customer/payment-options'
import { boundedBody } from '@/lib/customer/payment-proof'
import { bookingDetailsUrl } from '../../booking-filters'

const replyError = (error: string, status: number) => Response.json({ error }, { status })

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  if (!origin || origin !== new URL(request.url).origin || (site && site !== 'same-origin')) {
    return replyError('This reservation request could not be verified.', 403)
  }
  const actor = await getWorkspaceActor()
  if (!actor) return replyError('Sign in to create a walk-in reservation.', 401)
  if ((!actor.administrator && actor.temporary) || !canUse(actor, 'reservations.create')) {
    return replyError('Your role cannot create walk-in reservations.', 403)
  }
  const type = request.headers.get('content-type')
  if (!type?.startsWith('multipart/form-data;')) return replyError('Use the walk-in form to create a reservation.', 415)
  let form: FormData
  try {
    const body = await boundedBody(request, proofByteLimit + 32 * 1024)
    if (!body) return replyError('Choose a proof image up to 4 MB.', 413)
    form = await new Response(new Uint8Array(body), { headers: { 'Content-Type': type } }).formData()
  } catch {
    return replyError('The request could not be read. Try submitting again.', 400)
  }
  const method = form.get('method')
  if ((method === 'cash' && !canUse(actor, 'payments.cash')) || (method === 'wallet' && !canUse(actor, 'payments.review'))) {
    return replyError('Your role cannot record that payment method.', 403)
  }
  try {
    const booking = await submitWalkIn(BigInt(actor.id), form, canUse(actor, 'reservations.decide'))
    revalidateBookings()
    revalidatePath('/admin/customers')
    revalidatePath('/admin/analytics')
    revalidatePath('/admin/audit-log')
    return Response.json({
      reference: booking.referenceCode, status: booking.reservationStatus,
      href: bookingDetailsUrl({ status: booking.reservationStatus === 'pending' ? 'pending' : 'history', q: '', page: 1 }, String(booking.id)),
    }, { status: 201 })
  } catch (error) {
    if (error instanceof BookingInputError || error instanceof PaymentInputError) return replyError(error.message, 400)
    console.error('Walk-in reservation failed', error instanceof Error ? error.name : '')
    return replyError('The walk-in reservation could not be created. Review the details and try again.', 503)
  }
}
