import { Prisma } from '@/generated/prisma/client'
import { dateOffset } from '@/lib/admin/report-filters'
import { customerDb } from './db'
import { loadFacilityPhotos } from './facility-photos'
import { recordedVisitType, type ReservationFilters, reservationStatuses, type RequestType } from './reservation-options'
import { reservationMoney } from './reservation-payment'

export const paymentFields = {
  id: true, amount: true, currency: true, paymentMethod: true, paymentStatus: true, verificationSource: true,
  referenceNumber: true, paymentDate: true, createdAt: true, paymentType: true,
} satisfies Prisma.PaymentSelect
const items = {
  orderBy: { id: 'asc' },
  select: {
    id: true, rateUnit: true, unitRateAtBooking: true, currency: true,
    facility: { select: { id: true, name: true, capacity: true, operationalStatus: true } },
  },
} satisfies Prisma.ReservationItemFindManyArgs
export const financialFields = {
  bookingCharges: true,
  items,
  payments: { select: paymentFields },
  extensions: { where: { extensionStatus: 'approved' }, orderBy: [{ previousEndAt: 'asc' }, { id: 'asc' }], select: {
    id: true, previousEndAt: true, requestedEndAt: true, extensionAmount: true, currency: true, approvedAt: true, payments: { select: paymentFields },
  } },
} satisfies Prisma.ReservationSelect

const summaryFields = {
  id: true, referenceCode: true, reservationStatus: true, bookedStartAt: true, bookedEndAt: true, guestCount: true,
  ...financialFields,
} satisfies Prisma.ReservationSelect

const requestFields = {
  id: true, requestType: true, requestStatus: true, requestReason: true, requestedStartAt: true, requestedEndAt: true,
  requestedGuestCount: true, requestedFacility: { select: { name: true } }, createdAt: true, reviewedAt: true,
} satisfies Prisma.ReservationChangeRequestSelect

function visitFrom(row: { items: { rateUnit: string }[]; bookedStartAt: Date; bookedEndAt: Date }) {
  return recordedVisitType(row.items.map(item => item.rateUnit), row.bookedStartAt, row.bookedEndAt)
}

const pageSize = 15
function pageOf<T>(rows: T[], requestedPage: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.min(requestedPage, pages)
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), page, pages, count: rows.length }
}

function listConditions(customerId: bigint, filters: ReservationFilters): Prisma.ReservationWhereInput {
  const tab = filters.tab === 'history' ? 'history' : 'current'
  const search = filters.q.replace(/[\\%_]/g, '\\$&')
  const contains = { contains: search, mode: 'insensitive' as const }
  return {
    customerId,
    reservationStatus: filters.status || { in: [...reservationStatuses[tab]] },
    ...(search && { OR: [{ referenceCode: contains }, { items: { some: { facility: { name: contains } } } }] }),
    ...(filters.from && { bookedEndAt: { gt: new Date(filters.from + 'T00:00:00+08:00') } }),
    ...(filters.to && filters.to !== '9999-12-31' && { bookedStartAt: { lt: new Date(dateOffset(filters.to, 1) + 'T00:00:00+08:00') } }),
  }
}

export async function loadReservationList(customerId: bigint, filters: ReservationFilters) {
  const db = customerDb()
  const where = listConditions(customerId, filters)
  const orderBy: Prisma.ReservationOrderByWithRelationInput[] = [{ createdAt: 'desc' }, { id: 'desc' }]
  let count: number
  let matchingIds: bigint[] | undefined
  if (filters.visit) {
    const records = await db.reservation.findMany({
      where, orderBy, select: { id: true, bookedStartAt: true, bookedEndAt: true, items: { select: { rateUnit: true } } },
    })
    matchingIds = records.filter(row => visitFrom(row) === filters.visit).map(row => row.id)
    count = matchingIds.length
  } else {
    count = await db.reservation.count({ where })
  }
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const page = Math.min(filters.page, pages)
  const skip = (page - 1) * pageSize
  const rows = count ? await db.reservation.findMany({
    where: matchingIds ? { ...where, id: { in: matchingIds.slice(skip, skip + pageSize) } } : where,
    orderBy, ...(matchingIds ? {} : { skip, take: pageSize }), select: summaryFields,
  }) : []
  const photoIds = [...new Set(rows.flatMap(row => row.items[0] ? [row.items[0].facility.id.toString()] : []))]
  const photos = await loadFacilityPhotos(photoIds, true)
  return {
    page, pages, count,
    rows: rows.map(row => {
      const facilities = [...new Map(row.items.map(item => [item.facility.id, item.facility.name])).values()]
      return { ...row, facilities, visitType: visitFrom(row),
        photo: row.items[0] ? photos.get(row.items[0].facility.id.toString())?.[0] ?? null : null, payment: reservationMoney(row) }
    }),
  }
}

export async function loadReservationCounts(customerId: bigint, userId: bigint) {
  const db = customerDb()
  const [total, changes, extensions] = await Promise.all([
    db.reservation.count({ where: { customerId } }),
    db.reservationChangeRequest.count({ where: { reservation: { customerId }, requestedBy: userId, requestStatus: 'pending' } }),
    db.reservationExtension.count({ where: { reservation: { customerId }, extensionStatus: 'pending' } }),
  ])
  return { total, pending: changes + extensions }
}

const requestBooking = {
  select: {
    id: true, referenceCode: true, bookedStartAt: true, bookedEndAt: true, guestCount: true, reservationStatus: true,
    scheduleRevision: true, createdAt: true, submissionKey: true,
    items: { orderBy: { id: 'asc' }, select: { id: true, rateUnit: true, facility: { select: { id: true, name: true } } } },
  },
} satisfies Prisma.ReservationDefaultArgs

type RequestBookingSnapshot = { start: Date; end: Date; pax: number | null }

async function requestBookingSnapshots(customerId: bigint, userId: bigint, requestIds: bigint[]) {
  if (!requestIds.length) return new Map<bigint, RequestBookingSnapshot>()
  // Approved changes update the live booking. Its audit entry preserves the comparison.
  const records = await customerDb().$queryRaw<{
    id: bigint; start: string | null; end: string | null; pax: number | null
  }[]>`
    SELECT DISTINCT ON (r.id) r.id, a.details #>> '{before,start}' AS "start",
      a.details #>> '{before,end}' AS "end", (a.details #>> '{before,pax}')::integer AS pax
    FROM public.tblreservation_change_requests r
    JOIN public.tblreservations b ON b.id = r.reservation_id
    JOIN public.tblaudit_logs a ON a.entity_name = 'tblreservations' AND a.record_id = b.id::text
      AND a.action = 'reservation_request_applied' AND a.details->>'request_id' = r.id::text
    WHERE b.customer_id = ${customerId} AND r.requested_by = ${userId} AND r.request_status = 'approved'
      AND r.id IN (${Prisma.join(requestIds)})
    ORDER BY r.id, a.id DESC
  `
  const snapshots = records.flatMap(record => {
    if (!record.start || !record.end) return []
    const start = new Date(record.start)
    const end = new Date(record.end)
    return start < end ? [[record.id, { start, end, pax: record.pax }] as const] : []
  })
  return new Map(snapshots)
}

export async function loadReservationRequests(customerId: bigint, userId: bigint, page: number, saved: unknown, focused?: unknown) {
  const db = customerDb()
  const [changes, extensions] = await Promise.all([
    db.reservationChangeRequest.findMany({ where: { reservation: { customerId }, requestedBy: userId },
      select: { ...requestFields, requestedAgainstRevision: true, revision: true, replacedItemId: true, requestedFacilityId: true,
        reservation: requestBooking } }),
    db.reservationExtension.findMany({ where: { reservation: { customerId } },
      select: { id: true, revision: true, extensionStatus: true, requestReason: true, requestedEndAt: true, additionalHours: true,
        previousEndAt: true, createdAt: true, approvedAt: true, reservation: requestBooking } }),
  ])
  const rows = [
    ...changes.map(change => ({ ...change, type: change.requestType as RequestType, key: change.requestType + '-' + change.id,
      status: change.requestStatus, hours: null, previousEndAt: null })),
    ...extensions.map(extension => ({ ...extension, type: 'extension' as const, key: 'extension-' + extension.id, status: extension.extensionStatus,
      reviewedAt: extension.approvedAt, requestedStartAt: null, requestedGuestCount: null, requestedFacility: null,
      replacedItemId: null, requestedFacilityId: null, hours: extension.additionalHours.toString() })),
  ].sort((a, b) => +b.createdAt - +a.createdAt || b.key.localeCompare(a.key))
  const focusIndex = typeof focused === 'string' ? rows.findIndex(row => row.key === focused) : -1
  const result = pageOf(rows, focusIndex >= 0 ? Math.floor(focusIndex / pageSize) + 1 : page)
  const rejectedExtensions = result.rows.filter(row => row.type === 'extension' && row.status === 'rejected')
  const [snapshots, extensionReviews] = await Promise.all([
    requestBookingSnapshots(customerId, userId,
      result.rows.filter(row => row.type !== 'extension' && row.status === 'approved').map(row => row.id)),
    rejectedExtensions.length ? db.auditLog.findMany({
      where: { action: 'reservation_extension_reviewed', entityName: 'tblreservation_extensions',
        recordId: { in: rejectedExtensions.map(row => row.id.toString()) } },
      orderBy: { id: 'asc' }, select: { recordId: true, createdAt: true },
    }) : [],
  ])
  const extensionReviewDates = new Map(extensionReviews.map(event => [event.recordId, event.createdAt]))
  return {
    ...result,
    rows: result.rows.map(row => {
      let original: RequestBookingSnapshot | undefined
      if ('requestedAgainstRevision' in row) {
        const booking = row.reservation
        original = snapshots.get(row.id)
        if (!original && row.requestedAgainstRevision === booking.scheduleRevision) {
          original = { start: booking.bookedStartAt, end: booking.bookedEndAt, pax: booking.guestCount }
        }
      }
      const reviewedAt = row.reviewedAt ?? (row.type === 'extension' && row.status === 'rejected' ? extensionReviewDates.get(row.id.toString()) : undefined)
      return { ...row, original, reviewedAt }
    }),
    saved: rows.find(row => row.key === saved && row.status === 'pending')?.key,
  }
}

export async function loadReservation(customerId: bigint, userId: bigint, id: bigint) {
  const detailPayments = { select: { ...paymentFields, proof: { select: { paymentId: true } } } }
  const row = await customerDb().reservation.findFirst({
    where: { id, customerId },
    select: {
      ...summaryFields, createdAt: true, confirmedAt: true, cancelledAt: true, checkedInAt: true, checkedOutAt: true, scheduleRevision: true,
      payments: detailPayments,
      extensions: { ...financialFields.extensions, select: { ...financialFields.extensions.select, payments: detailPayments } },
      changeRequests: { where: { requestedBy: userId }, select: requestFields },
      statusHistory: { select: { newStatus: true, changedAt: true, changeReason: true }, orderBy: [{ changedAt: 'asc' }, { id: 'asc' }] },
    },
  })
  if (!row) return null
  const db = customerDb()
  const [pendingExtensions, photos] = await Promise.all([
    db.reservationExtension.count({ where: { reservationId: id, reservation: { customerId }, extensionStatus: 'pending' } }),
    loadFacilityPhotos(row.items.map(item => item.facility.id.toString()), true),
  ])
  const pending: RequestType[] = row.changeRequests.filter(request => request.requestStatus === 'pending').map(request => request.requestType as RequestType)
  if (pendingExtensions) pending.push('extension')
  return {
    row, pending, photos, payment: reservationMoney(row), visitType: visitFrom(row),
    rebooked: row.changeRequests.some(request => request.requestStatus === 'approved' && request.requestedStartAt),
  }
}

export async function loadReplacementFacilities() {
  return customerDb().facility.findMany({
    where: { operationalStatus: 'active', capacity: { gt: 0 } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, capacity: true, facilityRates: { select: { rateUnit: true } } },
  })
}
