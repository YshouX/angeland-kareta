'use server'

import { refresh, revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { reservationsPath, type RequestType } from '@/lib/customer/reservation-options'
import { saveReservationRequest, withdrawReservationRequest, type RequestVersion } from '@/lib/customer/reservation-requests'

export type RequestActionState = { error?: string; conflict?: boolean; saved?: boolean }

export async function submitReservationRequest(id: string, revision: string, type: RequestType, _state: string, form: FormData) {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return 'Sign in to your Customer account to send a request.'
  let result
  try {
    result = await saveReservationRequest({ customerId: identity.customerId, userId: identity.userId }, id, revision, type, form)
  } catch (error) {
    console.error('Reservation request failed', error instanceof Error ? error.name : '')
    return 'Your request could not be submitted. Try again in a moment.'
  }
  if ('error' in result) return result.error
  revalidatePath(reservationsPath)
  revalidatePath(reservationsPath + '/' + id)
  revalidatePath('/customer')
  redirect(reservationsPath + '?tab=requests&saved=' + encodeURIComponent(result.key))
}

async function mutatePendingRequest(work: (actor: { customerId: string; userId: string }) => ReturnType<typeof withdrawReservationRequest>): Promise<RequestActionState> {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return { error: 'Sign in to your Customer account to manage this request.' }
  try {
    const result = await work({ customerId: identity.customerId, userId: identity.userId })
    if ('error' in result) {
      if (result.conflict) refresh()
      return result
    }
    revalidateBookings()
    return { saved: true }
  } catch (error) {
    console.error('Reservation request update failed', error instanceof Error ? error.name : '')
    return { error: 'The request could not be updated. Try again in a moment.' }
  }
}

export async function editPendingRequest(bookingId: string, bookingRevision: string, kind: RequestType, request: RequestVersion, form: FormData) {
  if (!request || typeof request.id !== 'string' || typeof request.revision !== 'string') return { error: 'Invalid reservation request.' }
  return mutatePendingRequest(actor => saveReservationRequest(actor, bookingId, bookingRevision, kind, form, request))
}

export async function withdrawPendingRequest(bookingId: string, kind: RequestType, request: RequestVersion) {
  if (!request || typeof request.id !== 'string' || typeof request.revision !== 'string') return { error: 'Invalid reservation request.' }
  return mutatePendingRequest(actor => withdrawReservationRequest(actor, bookingId, kind, request))
}
