import { Prisma } from '@/generated/prisma/client'
import { manilaDate, validDate } from '@/lib/admin/report-filters'
import { customerDb } from './db'
import { lockFacilityConditions, restrictingCondition } from './facility-availability'
import { facilityId, paxCount, visitType } from './facility-options'
import { extensionDetails, lastRebookingDate, movedVisit, normalizeRate, requestEligibility, requestLabels, type RequestType } from './reservation-options'
import { reservationRequestPolicy } from './reservation-policy'

export const requestReasonLimit = 1000
type Actor = { customerId: string; userId: string }
export type RequestVersion = { id: string; revision: string }
type Result = { error: string; conflict?: boolean } | { key: string }

const noLongerPending = { error: 'This request is no longer awaiting review.', conflict: true } as const
const staleRequest = { error: 'This request has changed. Close and reopen it to see the latest details.', conflict: true } as const
const staleBooking = { error: 'The reservation changed. Review your booking before sending a new request.', conflict: true } as const

async function lockOwnedBooking(db: Prisma.TransactionClient, id: bigint, customerId: bigint) {
  const [booking] = await db.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM public.tblreservations WHERE id = ${id} AND customer_id = ${customerId} FOR UPDATE
  `
  return booking
}

async function editableRequest(db: Prisma.TransactionClient, bookingId: bigint, userId: bigint, kind: RequestType, id: bigint, revision: string) {
  // Read the request after taking the parent lock so this statement sees any
  // edit or decision committed by the previous holder of that lock.
  const row = kind === 'extension'
    ? await db.reservationExtension.findFirst({
      where: { id, reservationId: bookingId, extensionStatus: 'pending' },
      select: { revision: true, previousEndAt: true },
    })
    : await db.reservationChangeRequest.findFirst({
      where: { id, reservationId: bookingId, requestedBy: userId, requestType: kind, requestStatus: 'pending' },
      select: { revision: true, requestedAgainstRevision: true },
    })
  if (!row) return noLongerPending
  if (row.revision.toString() !== revision) return staleRequest
  return row
}

async function auditRequestMutation(db: Prisma.TransactionClient, actor: bigint, id: bigint, bookingId: bigint, kind: RequestType, action: 'edited' | 'withdrawn') {
  await db.auditLog.createMany({ data: {
    userId: actor, action: 'reservation_request_' + action,
    entityName: kind === 'extension' ? 'tblreservation_extensions' : 'tblreservation_change_requests',
    recordId: id.toString(), details: { reservation_id: bookingId.toString(), type: kind },
  } })
}

export async function withdrawReservationRequest(actor: Actor, reservation: string, kind: RequestType, request: RequestVersion): Promise<Result> {
  const id = facilityId(reservation)
  const requestId = facilityId(request.id)
  if (!id || !requestId || !Object.hasOwn(requestLabels, kind) || !/^\d{1,19}$/.test(request.revision)) {
    return { error: 'Invalid reservation request.' }
  }
  const userId = BigInt(actor.userId)
  return customerDb().$transaction(async db => {
    if (!await lockOwnedBooking(db, id, BigInt(actor.customerId))) return { error: 'Reservation unavailable.' }
    const row = await editableRequest(db, id, userId, kind, requestId, request.revision)
    if ('error' in row) return row
    if (kind === 'extension') {
      await db.reservationExtension.update({
        where: { id: requestId, extensionStatus: 'pending', revision: row.revision }, data: { extensionStatus: 'withdrawn' },
      })
    } else {
      await db.reservationChangeRequest.update({
        where: { id: requestId, requestStatus: 'pending', revision: row.revision }, data: { requestStatus: 'withdrawn' },
      })
    }
    await auditRequestMutation(db, userId, requestId, id, kind, 'withdrawn')
    return { key: kind + '-' + requestId }
  })
}

export async function saveReservationRequest(actor: Actor, reservation: string, revision: string, kind: RequestType, input: FormData, edit?: RequestVersion): Promise<Result> {
  const id = facilityId(reservation)
  const editId = edit ? facilityId(edit.id) : null
  if (!id || !Object.hasOwn(requestLabels, kind) || !/^\d{1,19}$/.test(revision)) return { error: 'Invalid reservation request.' }
  if (edit && (!editId || !/^\d{1,19}$/.test(edit.revision))) return { error: 'Invalid reservation request.' }
  const reason = input.get('reason')
  if (typeof reason !== 'string' || !reason.trim() || reason.length > requestReasonLimit || reason.includes('\0')) {
    return { error: 'Enter a reason of up to 1,000 characters.' }
  }

  return customerDb().$transaction(async db => {
    if (kind !== 'cancellation') await lockFacilityConditions(db)
    const customerId = BigInt(actor.customerId)
    const userId = BigInt(actor.userId)
    // Every customer submission locks the same owned parent, including requests stored as extensions.
    // Existing revision and schedule triggers use this row too.
    if (!await lockOwnedBooking(db, id, customerId)) return { error: 'Reservation unavailable.' }
    const existing = edit && editId ? await editableRequest(db, id, userId, kind, editId, edit.revision) : null
    if (existing && 'error' in existing) return existing

    const booking = await db.reservation.findFirstOrThrow({
      where: { id, customerId },
      select: {
        reservationStatus: true, bookedStartAt: true, bookedEndAt: true, createdAt: true, guestCount: true, scheduleRevision: true, submissionKey: true,
        items: { select: { id: true, rateUnit: true, currency: true, facility: { select: { id: true, capacity: true, operationalStatus: true } } } },
        changeRequests: { where: { OR: [{ requestStatus: 'pending' }, { requestStatus: 'approved', requestedStartAt: { not: null } }] },
          select: { id: true, requestType: true, requestStatus: true } },
        extensions: { where: { extensionStatus: 'pending', ...(kind === 'extension' && editId ? { id: { not: editId } } : {}) },
          select: { id: true }, take: 1 },
      },
    })
    if (booking.scheduleRevision.toString() !== revision) {
      return edit ? staleBooking : { error: 'The reservation changed. Reopen the form to review the latest details.' }
    }
    if (existing && ('requestedAgainstRevision' in existing
      ? existing.requestedAgainstRevision !== booking.scheduleRevision
      : +existing.previousEndAt !== +booking.bookedEndAt)) return staleBooking
    const now = new Date()
    const pending = booking.changeRequests.filter(request => request.requestStatus === 'pending' && (kind === 'extension' || request.id !== editId))
      .map(request => request.requestType as RequestType)
    if (booking.extensions.length) pending.push('extension')
    const rebooked = booking.changeRequests.some(request => request.requestStatus === 'approved')
    const policy = reservationRequestPolicy()
    const eligibility = requestEligibility(booking, kind, now, pending, rebooked, policy)
    if (eligibility) return { error: eligibility }

    let start = booking.bookedStartAt
    let end = booking.bookedEndAt
    const extension = kind === 'extension' ? extensionDetails(end, input.get('hours')) : null
    if (kind === 'extension' && !extension) return { error: 'Enter the additional time in whole hours.' }

    let moved = false
    let pax: number | undefined
    let replacedItemId: bigint | undefined
    let requestedFacilityId: bigint | undefined
    let facilities = booking.items
    if (kind === 'change') {
      const day = input.get('date')
      if (!validDate(day)) return { error: 'Choose a valid check-in date.' }
      moved = day !== manilaDate(start)
      if (moved) {
        const window = movedVisit(start, end, day)
        if (!window || window.start <= now) return { error: 'Choose a check-in date in the future.' }
        if (booking.reservationStatus === 'confirmed' && day > lastRebookingDate(booking, policy)) {
          return { error: `Choose a date within ${policy.confirmedRebookingDays} days of the original booking date.` }
        }
        start = window.start
        end = window.end
      }
      if (booking.reservationStatus === 'confirmed' || booking.submissionKey) {
        if (!moved) return { error: 'Choose a new check-in date.' }
        if (input.has('pax') || input.has('replacedItem') || input.has('replacement')) return { error: 'Use this form to request a date change. Contact the resort to change your facilities or guest mix.' }
      } else {
        pax = paxCount(input.get('pax'))
        if (!pax) return { error: 'Enter a valid Pax count.' }
        if (pax === booking.guestCount) pax = undefined
        const itemInput = input.get('replacedItem')
        const facilityInput = input.get('replacement')
        if (itemInput || facilityInput) {
          const item = facilities.find(row => row.id === facilityId(itemInput))
          requestedFacilityId = facilityId(facilityInput)
          if (!item || !visitType(normalizeRate(item.rateUnit)) || !requestedFacilityId || facilities.some(row => row.facility.id === requestedFacilityId)) {
            return { error: 'Select a booked facility and a different replacement.' }
          }
          const facility = await db.facility.findUnique({ where: { id: requestedFacilityId },
            select: { id: true, capacity: true, operationalStatus: true } })
          if (facility?.operationalStatus !== 'active' || !facility.capacity) return { error: 'The replacement facility is unavailable.' }
          const rates = await db.facilityRate.findMany({
            where: { facilityId: facility.id, effectiveFrom: { lte: start }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: start } }] },
            select: { currency: true, rateUnit: true }, orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
          })
          const rate = rates.find(rate => normalizeRate(rate.rateUnit) === normalizeRate(item.rateUnit))
          if (!rate || rate.currency !== item.currency) return { error: 'The replacement has no compatible rate for the requested visit.' }
          replacedItemId = item.id
          facilities = facilities.map(row => row.id === item.id ? { ...row, facility } : row)
        }
        if (!moved && !pax && !requestedFacilityId) return { error: 'Choose a new date, Pax count, or replacement facility.' }
      }
    }

    if (pax || requestedFacilityId) {
      const rentals = [...new Map(facilities.filter(item => normalizeRate(item.rateUnit) !== 'add_on').map(item => [item.facility.id, item.facility])).values()]
      if (!rentals.length || rentals.some(facility => !facility.capacity)) return { error: 'Capacity is unavailable for one or more facilities.' }
      const capacity = rentals.reduce((total, facility) => total + (facility.capacity ?? 0), 0)
      const party = pax ?? booking.guestCount
      if (party !== null && party > capacity) return { error: `The requested facilities can accommodate up to ${capacity} Pax.` }
    }

    if (moved || requestedFacilityId || extension) {
      const inventory = [...new Set(facilities.map(item => item.facility.id))]
      if (!inventory.length || facilities.some(item => item.facility.operationalStatus !== 'active')) {
        return { error: 'One or more reserved facilities are unavailable for the requested period.' }
      }
      const windowStart = extension ? end : start
      const windowEnd = extension?.requestedEndAt ?? end
      const condition = await restrictingCondition(db, inventory, { start: windowStart, end: windowEnd })
      if (condition) return { error: condition }
      const [overlap] = await db.$queryRaw<{ booked: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM public.tblreservation_items
          WHERE facility_id IN (${Prisma.join(inventory)}) AND reservation_id <> ${id}
            AND blocking_period && tstzrange(${windowStart.toISOString()}::timestamptz, ${windowEnd.toISOString()}::timestamptz, '[)')
        ) AS booked
      `
      if (overlap.booked) return { error: 'One or more facilities are already booked for the requested period.' }
    }

    if (existing && editId) {
      const requestReason = reason.trim()
      if (extension) {
        await db.reservationExtension.update({
          where: { id: editId, extensionStatus: 'pending', revision: existing.revision },
          data: { requestedEndAt: extension.requestedEndAt, additionalHours: extension.hours, extensionAmount: extension.amount,
            requestReason, revision: { increment: 1 } },
        })
      } else {
        await db.reservationChangeRequest.update({
          where: { id: editId, requestStatus: 'pending', revision: existing.revision },
          data: { requestedStartAt: moved ? start : null, requestedEndAt: moved ? end : null, requestedGuestCount: pax ?? null,
            requestedFacilityId: requestedFacilityId ?? null, replacedItemId: replacedItemId ?? null, requestReason, revision: { increment: 1 } },
        })
      }
      await auditRequestMutation(db, userId, editId, id, kind, 'edited')
      return { key: kind + '-' + editId }
    }

    if (extension) {
      const record = await db.reservationExtension.create({ data: {
        reservationId: id, previousEndAt: end, requestedEndAt: extension.requestedEndAt,
        additionalHours: extension.hours, extensionAmount: extension.amount, requestReason: reason.trim(),
      }, select: { id: true } })
      return { key: 'extension-' + record.id }
    }

    if (requestedFacilityId) {
      const record = await db.reservationChangeRequest.create({ data: {
        reservationId: id, requestedBy: userId, requestType: kind, requestedStartAt: moved ? start : null, requestedEndAt: moved ? end : null,
        requestedGuestCount: pax, requestedFacilityId, replacedItemId, requestReason: reason.trim(), requestedAgainstRevision: booking.scheduleRevision,
      }, select: { id: true } })
      await db.auditLog.createMany({ data: { userId, action: 'reservation_request_submitted', entityName: 'tblreservation_change_requests',
        recordId: record.id.toString(), details: { reservation_id: id.toString(), type: kind } } })
      return { key: kind + '-' + record.id }
    }

    const [record] = await db.$queryRaw<{ id: bigint }[]>`
      SELECT public.angeland_submit_reservation_request(
        ${userId}, ${id}, ${kind}::varchar(20), ${moved ? start.toISOString() : null}::timestamptz,
        ${moved ? end.toISOString() : null}::timestamptz, ${pax ?? null}::integer, ${reason.trim()}
      ) AS id
    `
    return { key: kind + '-' + record.id }
  })
}
