'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { checkInWalkIn, decideBooking } from '@/lib/admin/reservation-booking'
import { BookingInputError } from '@/lib/customer/booking'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { facilityId } from '@/lib/customer/facility-options'
import { bookingDetailsUrl, bookingUrl, type BookingFilters } from './booking-filters'

export async function recordWalkInArrival(id: string, filters: BookingFilters, _previous: string, form: FormData) {
  const actor = await requireWorkspace('reservations.decide')
  const booking = facilityId(id)
  if (!booking || form.get('confirmed') !== 'yes') return 'Confirm the guest has arrived before checking in.'
  try {
    await checkInWalkIn(BigInt(actor.id), booking)
  } catch (error) {
    if (error instanceof BookingInputError) return error.message
    console.error('Walk-in check-in failed', error instanceof Error ? error.name : '')
    return 'Check-in could not be recorded. Review the reservation and try again.'
  }
  revalidateBookings()
  revalidatePath('/admin/analytics')
  revalidatePath('/admin/audit-log')
  redirect(bookingDetailsUrl(filters, id))
}

export async function resolveBooking(id: string, filters: BookingFilters, _previous: string, form: FormData) {
  const actor = await requireWorkspace('reservations.decide')
  const booking = facilityId(id)
  const decision = form.get('decision')
  const reason = form.get('reason')
  if (!booking || (decision !== 'confirm' && decision !== 'reject') || typeof reason !== 'string') return 'Select a reservation decision.'
  try {
    await decideBooking(BigInt(actor.id), booking, decision, reason)
  } catch (error) {
    if (error instanceof BookingInputError) return error.message
    console.error('Reservation review failed', error instanceof Error ? error.name : '')
    return 'The reservation could not be updated. Refresh and review the latest availability.'
  }
  revalidateBookings()
  redirect(bookingUrl(filters, decision === 'confirm' ? 'confirmed' : 'rejected'))
}
