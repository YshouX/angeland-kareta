'use server'

import { requireWorkspace } from '@/lib/admin/staff-auth'
import { redirect } from 'next/navigation'
import { collectReservationCash, recordReservationCash } from '@/lib/admin/reservation-booking'
import { adminPaymentHref, readAdminPaymentFilters, type AdminPaymentFilters } from '@/lib/admin/payment-filters'
import { BookingInputError } from '@/lib/customer/booking'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { facilityId } from '@/lib/customer/facility-options'
import { PaymentInputError, reviewPaymentProof } from '@/lib/customer/payment-mutations'

export async function resolvePaymentProof(id: string, _state: string, form: FormData) {
  const choice = form.get('decision')
  const actor = await requireWorkspace(choice === 'cash' ? 'payments.cash' : 'payments.review')
  const payment = facilityId(id)
  const reason = form.get('reason')
  if (!payment || (choice !== 'approve' && choice !== 'reject' && choice !== 'cash') || typeof reason !== 'string' ||
      form.get('confirmed') !== 'yes') return 'Confirm the payment decision to continue.'
  try {
    if (choice === 'cash') await recordReservationCash(BigInt(actor.id), payment, form.get('cashAmount'))
    else await reviewPaymentProof(BigInt(actor.id), payment, choice, reason)
  } catch (error) {
    if (error instanceof PaymentInputError || error instanceof BookingInputError) return error.message
    console.error('Manual payment review failed', error instanceof Error ? error.name : '')
    return 'The payment could not be reviewed. Try again in a moment.'
  }
  revalidateBookings()
  return ''
}

export async function recordAdditionalCash(id: string, filters: AdminPaymentFilters, _state: string, form: FormData) {
  const actor = await requireWorkspace('payments.cash')
  const reservation = facilityId(id)
  if (!reservation || form.get('confirmed') !== 'yes') return 'Confirm the cash collection to continue.'
  let payment: string
  try {
    payment = await collectReservationCash(BigInt(actor.id), reservation, form.get('amount'), form.get('key'))
  } catch (error) {
    if (error instanceof BookingInputError) return error.message
    console.error('Cash collection failed', error instanceof Error ? error.name : '')
    return 'The cash payment could not be recorded. Retry this form to check the result.'
  }
  revalidateBookings()
  redirect(adminPaymentHref(readAdminPaymentFilters({ tab: filters.tab, q: filters.q, page: String(filters.page) }), { payment }))
}
