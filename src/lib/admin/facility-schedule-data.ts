import { Prisma } from '@/generated/prisma/client'
import { facilityConditions } from '@/lib/customer/facility-availability'
import { customerDb } from '@/lib/customer/db'
import { recordedVisitType, dateTimeText, timeText, visitLabel } from '@/lib/customer/reservation-options'
import { facilityCategory } from '@/lib/facility-category'
import { type FacilityCategory } from '@/lib/customer/facility-options'
import { bookingDetailsUrl } from '@/app/admin/reservations/booking-filters'
import { dateOffset } from './report-filters'
import { calendarMidnight, calendarPeriod, calendarStatuses, periodAvailability, slotAvailability, type CalendarQuery, type ScheduleRate, type SlotAvailability } from './facility-schedule'

type BookingRow = {
  id: string; facilityId: string; customerId: string; name: string; reference: string; pax: number | null
  status: keyof typeof calendarStatuses; unit: string; start: Date; end: Date; blocks: boolean
}
export type ScheduleBooking = ReturnType<typeof displayBooking>
export type FacilityChoice = { id: string; name: string; category: FacilityCategory }
export type FacilitySchedule = FacilityChoice & { availability: SlotAvailability[]; advisories: string[][]; holds: { start: number; end: number }[]; bookings: ScheduleBooking[] }

function groupByFacility<T extends { facilityId: string }>(records: T[]) {
  const grouped = new Map<string, T[]>()
  for (const record of records) {
    const matches = grouped.get(record.facilityId)
    if (matches) matches.push(record)
    else grouped.set(record.facilityId, [record])
  }
  return grouped
}

function displayBooking(row: BookingRow) {
  const visit = recordedVisitType([row.unit], row.start, row.end)
  const minutes = Math.max(1, Math.round((+row.end - +row.start) / 60_000))
  const hours = Math.floor(minutes / 60)
  const duration = [hours ? `${hours} hr` : '', minutes % 60 ? `${minutes % 60} min` : ''].filter(Boolean).join(' ')
  return {
    id: row.id, name: row.name, reference: row.reference, pax: row.pax, status: row.status,
    start: +row.start, end: +row.end, arrival: dateTimeText(row.start), departure: dateTimeText(row.end),
    times: `${timeText(row.start)} – ${timeText(row.end)}`, duration, visit, visitLabel: visitLabel(visit),
    href: bookingDetailsUrl({ status: 'all', page: 1, customer: row.customerId, q: row.reference }, row.id),
  }
}

export async function loadFacilitySchedule(query: CalendarQuery) {
  const period = calendarPeriod(query)
  const start = new Date(calendarMidnight(period.start)).toISOString()
  // The last visible day's overnight slot can be blocked by an arrival on the following day.
  const until = new Date(calendarMidnight(dateOffset(period.until, 1))).toISOString()
  return customerDb().$transaction(async tx => {
    const inventory = await tx.facility.findMany({ orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, facilityType: true, operationalStatus: true, capacity: true } })
    const choices = inventory.map(row => ({ id: row.id.toString(), name: row.name, category: facilityCategory(row.facilityType) ?? 'other' as const }))
    const eligible = choices.filter(choice => !query.category || choice.category === query.category)
    const facility = eligible.some(choice => choice.id === query.facility) ? query.facility : ''
    const selected = eligible.filter(choice => !facility || choice.id === facility)
    if (!selected.length) return { choices, rows: [], facility }
    const facilityIds = selected.map(choice => BigInt(choice.id))
    const ids = Prisma.join(facilityIds)
    const conditions = await facilityConditions(tx, facilityIds, period.start, period.until)
    const rates = await tx.$queryRaw<(ScheduleRate & { facilityId: string })[]>`
      SELECT facility_id::text AS "facilityId", rate_unit AS unit, effective_from AS "from", effective_to AS until
      FROM public.tblfacility_rates WHERE facility_id IN (${ids}) AND effective_from < ${until}::timestamptz
        AND (effective_to IS NULL OR effective_to > ${start}::timestamptz)
    `
    const bookings = await tx.$queryRaw<BookingRow[]>`
      SELECT DISTINCT ON (i.facility_id, r.id)
        r.id::text AS id, i.facility_id::text AS "facilityId", r.customer_id::text AS "customerId", r.reference_code AS reference,
        concat_ws(' ', c.first_name, c.last_name) AS name, r.guest_count AS pax, r.reservation_status AS status, i.rate_unit AS unit,
        coalesce(lower(i.blocking_period), r.booked_start_at) AS start,
        coalesce(upper(i.blocking_period), r.booked_end_at) AS "end", i.blocking_period IS NOT NULL AS blocks
      FROM public.tblreservation_items i
      JOIN public.tblreservations r ON r.id = i.reservation_id
      JOIN public.tblcustomers c ON c.id = r.customer_id
      WHERE i.facility_id IN (${ids}) AND (
        i.blocking_period && tstzrange(${start}::timestamptz, ${until}::timestamptz, '[)')
        OR (i.blocking_period IS NULL AND r.booked_start_at < ${until}::timestamptz AND r.booked_end_at > ${start}::timestamptz)
      )
      ORDER BY i.facility_id, r.id, i.blocking_period IS NOT NULL DESC,
        regexp_replace(lower(btrim(i.rate_unit)), '[[:space:]-]+', '_', 'g') IN ('day_tour', 'overnight') DESC, i.id
    `
    const bookingGroups = groupByFacility(bookings)
    const rateGroups = groupByFacility(rates)
    const byId = new Map(inventory.map(row => [String(row.id), row]))
    const visibleEnd = calendarMidnight(period.until)
    const rows: FacilitySchedule[] = selected.flatMap(choice => {
      const records = bookingGroups.get(choice.id) ?? []
      const holds = records.filter(row => row.blocks && (row.status === 'confirmed' || row.status === 'checked_in'))
        .map(row => ({ start: +row.start, end: +row.end }))
      const availableRates = rateGroups.get(choice.id) ?? []
      const scopedConditions = conditions.filter(condition => condition.facilityId === null || String(condition.facilityId) === choice.id)
        .map(condition => ({ from: condition.startsOn.toISOString().slice(0, 10), to: condition.endsOn.toISOString().slice(0, 10),
          summary: condition.advisory, restricted: condition.restrictBooking }))
      const availability = period.days.map(day => slotAvailability(day, byId.get(choice.id)!, availableRates, holds, scopedConditions))
      const advisories = period.days.map(day => [...new Set(scopedConditions.filter(condition => condition.from <= day && condition.to >= day)
        .map(condition => condition.summary))])
      const overall = periodAvailability(availability)
      if (query.availability && query.availability !== overall) return []
      const visible = records.filter(row => +row.start < visibleEnd && (!query.status || query.status === row.status))
        .map(displayBooking).filter(booking => !query.visit || query.visit === booking.visit)
      return [{ ...choice, availability, advisories, holds: holds.filter(hold => hold.start < visibleEnd), bookings: visible }]
    })
    return { choices, rows, facility }
  }, { isolationLevel: 'RepeatableRead' })
}
