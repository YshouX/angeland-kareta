'use server'

import { refresh } from 'next/cache'
import { DatabaseError } from 'pg'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { availabilityError, requestAvailability } from '@/lib/admin/request-availability'
import { facilityConditionLock } from '@/lib/customer/facility-availability'
import { transaction } from '@/lib/customer/db'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { requestReference } from './request-filters'

export async function reviewReservationRequest(reference: string, revision: string, _state: string, form: FormData) {
  const actor = await requireWorkspace('reservations.requests')
  const request = requestReference(reference)
  const decision = form.get('decision')
  const input = form.get('reason')
  if (!request || !/^\d{1,19}$/.test(revision) || (decision !== 'approved' && decision !== 'rejected')) return 'Choose a valid review decision.'
  const reason = typeof input === 'string' ? input.trim() : ''
  if (decision === 'rejected' && (!reason || reason.length > 1000 || reason.includes('\0'))) {
    return 'Enter a rejection reason of up to 1,000 characters.'
  }
  const id = request.id.toString()
  const extension = request.type === 'extension'

  try {
    const issue = await transaction(async client => {
      await client.query("SELECT public.angeland_require_permission($1, 'reservations.requests')", [actor.id])
      if (decision === 'approved' && request.type !== 'cancellation') await client.query(facilityConditionLock)
      const table = extension ? 'tblreservation_extensions' : 'tblreservation_change_requests'
      // Read the request in a new statement after taking the shared booking lock.
      await client.query(
        `SELECT r.id FROM public.${table} q JOIN public.tblreservations r ON r.id = q.reservation_id WHERE q.id = $1 FOR UPDATE OF r`,
        [id],
      )
      const { rows: [record] } = extension
        ? await client.query<{ status: string; in_future: boolean; revision: string }>(`
          SELECT q.extension_status AS status, q.revision::text, r.booked_end_at > clock_timestamp() AS in_future
          FROM public.tblreservation_extensions q JOIN public.tblreservations r ON r.id = q.reservation_id
          WHERE q.id = $1
        `, [id])
        : await client.query<{ status: string; in_future: boolean; revision: string }>(`
          SELECT q.request_status AS status, q.revision::text, r.booked_start_at > clock_timestamp()
            AND coalesce(q.requested_start_at, r.booked_start_at) > clock_timestamp() AS in_future
          FROM public.tblreservation_change_requests q JOIN public.tblreservations r ON r.id = q.reservation_id
          WHERE q.id = $1 AND q.request_type = $2
        `, [id, request.type])
      if (!record || record.status !== 'pending') return { conflict: true, message: 'This request is no longer awaiting review.' }
      if (record.revision !== revision) return { conflict: true, message: 'The customer updated this request. Review the latest details before deciding.' }
      if (decision === 'approved') {
        if (!record.in_future) return { message: 'The booking or proposed visit is outside the permitted review period.' }
        const blocked = availabilityError(await requestAvailability(client, request.type, id))
        if (blocked) return { message: blocked }
      }

      const command = extension
        ? 'SELECT public.angeland_review_reservation_extension($1, $2, $3::varchar, $4)'
        : 'SELECT public.angeland_review_reservation_request($1, $2, $3::varchar, $4)'
      await client.query(command, [actor.id, id, decision, decision === 'rejected' ? reason : null])
      return null
    })
    if (issue) {
      if (issue.conflict) refresh()
      return issue.message
    }
  } catch (error) {
    if (error instanceof DatabaseError) {
      if (error.code === '23P01') return 'A requested facility is unavailable for the proposed visit period.'
      if (error.code === '23514' || error.code === 'P0002') return 'The request can no longer be applied. Check the booking or reject the request.'
    }
    console.error('Reservation decision failed', error instanceof Error ? error.name : '')
    return 'The decision could not be saved. Try again.'
  }

  revalidateBookings()
  return ''
}
