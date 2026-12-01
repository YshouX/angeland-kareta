import { Prisma } from '@/generated/prisma/client'
import { visitTypes } from '@/lib/customer/facility-options'
import { manila } from './report-filters'
import { analyticsPeriod, type AnalyticsQuery } from './analytics-filters'

export type Period = ReturnType<typeof analyticsPeriod>
export type AnalyticsScope = { query: AnalyticsQuery; period: Period; facilities: bigint[] | null }
export const localMidnight = (day: string) => new Date(day + 'T00:00:00+08:00')
export const manilaDay = (timestamp: Prisma.Sql) => Prisma.sql`(${timestamp} AT TIME ZONE ${manila})::date`
export const rateUnit = (value: Prisma.Sql) => Prisma.sql`regexp_replace(lower(btrim(${value})), '[[:space:]-]+', '_', 'g')`
export const bookingChannel = rateUnit(Prisma.sql`r.booking_channel`)
export const actualArrival = Prisma.sql`coalesce(r.checked_in_at,
  CASE WHEN r.reservation_status = 'checked_out' THEN r.booked_start_at END)`
const localStart = Prisma.sql`(r.booked_start_at AT TIME ZONE ${manila})`
const originalEnd = Prisma.sql`(coalesce((
  SELECT min(e.previous_end_at) FROM public.tblreservation_extensions e
  WHERE e.reservation_id = r.id AND e.extension_status = 'approved'
), r.booked_end_at) AT TIME ZONE ${manila})`

// Prefer the recorded rental type. For legacy bookings use the exact original
// interval only when it matches a supported resort schedule.
export const recordedVisit = Prisma.sql`coalesce((
  SELECT CASE WHEN min(unit) = max(unit) THEN min(unit) END
  FROM (SELECT ${rateUnit(Prisma.sql`i.rate_unit`)} AS unit FROM public.tblreservation_items i WHERE i.reservation_id = r.id) u
  WHERE unit IN ('day_tour', 'overnight')
), CASE
  WHEN ${localStart}::time = ${visitTypes.day_tour.start}::time
    AND ${originalEnd} = ${localStart}::date + ${visitTypes.day_tour.end}::time THEN 'day_tour'
  WHEN ${localStart}::time = ${visitTypes.overnight.start}::time
    AND ${originalEnd} = (${localStart}::date + 1) + ${visitTypes.overnight.end}::time THEN 'overnight'
END, 'unrecorded')`

export function analyticsWhere({ query, facilities }: AnalyticsScope) {
  return Prisma.sql`
    ${query.channel ? Prisma.sql`AND ${bookingChannel} = ${query.channel}` : Prisma.empty}
    ${query.visit ? Prisma.sql`AND ${recordedVisit} = ${query.visit}` : Prisma.empty}
    ${facilities !== null ? Prisma.sql`AND EXISTS (
      SELECT 1 FROM public.tblreservation_items filter_item WHERE filter_item.reservation_id = r.id
        AND filter_item.facility_id = ANY(${facilities}::bigint[])
        AND ${rateUnit(Prisma.sql`filter_item.rate_unit`)} <> 'add_on'
    )` : Prisma.empty}`
}

export function bucket(day: Prisma.Sql, period: Period) {
  if (period.group === 'month') return Prisma.sql`to_char(${day}, 'YYYY-MM')`
  if (period.group === 'week') return Prisma.sql`(${period.start}::date + ((${day} - ${period.start}::date) / 7 * 7))::text`
  return Prisma.sql`${day}::text`
}

