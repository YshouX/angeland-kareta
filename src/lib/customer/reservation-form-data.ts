import { manilaDate } from '@/lib/admin/report-filters'
import { visitType } from './facility-options'
import { dateTimeText, lastRebookingDate, normalizeRate, reservationStatusLabel } from './reservation-options'
import type { reservationRequestPolicy } from './reservation-policy'
import type { loadReplacementFacilities } from './reservations'

type BookedItem = { id: bigint; rateUnit: string; facility: { id: bigint; name: string } }
type Booking = {
  id: bigint; scheduleRevision: bigint; referenceCode: string; reservationStatus: string; guestCount: number | null
  bookedStartAt: Date; bookedEndAt: Date; createdAt: Date; items: BookedItem[]
}

export function requestFormBooking(row: Booking, dateOnly: boolean, now: Date, policy: ReturnType<typeof reservationRequestPolicy>) {
  return {
    id: row.id.toString(), revision: row.scheduleRevision.toString(), reference: row.referenceCode,
    facilities: [...new Set(row.items.map(item => item.facility.name))].join(', ') || 'Facility unavailable',
    pax: row.guestCount, period: dateTimeText(row.bookedStartAt) + ' – ' + dateTimeText(row.bookedEndAt),
    checkIn: manilaDate(row.bookedStartAt), end: dateTimeText(row.bookedEndAt), status: reservationStatusLabel(row.reservationStatus),
    confirmed: row.reservationStatus === 'confirmed', dateOnly, today: manilaDate(now), rebookBy: lastRebookingDate(row, policy),
    noticeHours: policy.confirmedChangeNoticeHours,
  }
}

export function replacementOptions(items: BookedItem[], replacements: Awaited<ReturnType<typeof loadReplacementFacilities>>) {
  const bookedFacilities = new Set(items.map(item => item.facility.id))
  return items.flatMap(item => {
    const rate = normalizeRate(item.rateUnit)
    if (!visitType(rate)) return []
    const options = replacements.filter(facility => !bookedFacilities.has(facility.id) && facility.facilityRates.some(candidate => normalizeRate(candidate.rateUnit) === rate))
      .map(facility => ({ id: facility.id.toString(), name: facility.name }))
    return options.length ? [{ id: item.id.toString(), name: item.facility.name, options }] : []
  })
}
