import { Prisma } from '@/generated/prisma/client'
import { visitTypes } from '@/lib/customer/facility-options'
import { manila } from './report-filters'
import { analyticsWhere, localMidnight, rateUnit, type AnalyticsScope } from './analytics-sql'

export type UtilizationRow = { id: string; name: string; previous: boolean; booked: number; available: number; reservations: number }

export function analyticsUtilization(tx: Prisma.TransactionClient, scope: AnalyticsScope) {
  const { period, facilities, query } = scope
  const starts = localMidnight(period.start)
  const ends = localMidnight(period.until)
  const previous = localMidnight(period.previous)
  return tx.$queryRaw<UtilizationRow[]>`
    WITH periods AS (
      SELECT false AS previous, tstzrange(${starts}, ${ends}, '[)') AS duration
      UNION ALL SELECT true, tstzrange(${previous}, ${starts}, '[)')
    ), inventory AS (
      SELECT id, name FROM public.tblfacilities WHERE operational_status = 'active'
      ${facilities !== null ? Prisma.sql`AND id = ANY(${facilities}::bigint[])` : Prisma.empty}
    ), calendar AS (
      SELECT local_day::date AS day FROM generate_series(
        (${period.previous}::date - 1)::timestamp, ${period.end}::date::timestamp, '1 day'::interval
      ) local_day
    ), slots AS (
      SELECT visit.unit, ((calendar.day + visit.opens) AT TIME ZONE ${manila}) AS opens,
        ((calendar.day + visit.nights + visit.closes) AT TIME ZONE ${manila}) AS closes
      FROM calendar CROSS JOIN (
        VALUES ('day_tour', ${visitTypes.day_tour.start}::time, ${visitTypes.day_tour.end}::time, ${visitTypes.day_tour.nights}::int),
          ('overnight', ${visitTypes.overnight.start}::time, ${visitTypes.overnight.end}::time, ${visitTypes.overnight.nights}::int)
      ) visit(unit, opens, closes, nights)
      ${query.visit ? Prisma.sql`WHERE visit.unit = ${query.visit}` : Prisma.empty}
    ), bookable AS (
      SELECT f.id, p.previous, range_agg(tstzrange(s.opens, s.closes, '[)') * p.duration) AS available
      FROM inventory f CROSS JOIN slots s JOIN periods p ON tstzrange(s.opens, s.closes, '[)') && p.duration
      WHERE EXISTS (
        SELECT 1 FROM public.tblfacility_rates rate
        WHERE rate.facility_id = f.id AND ${rateUnit(Prisma.sql`rate.rate_unit`)} = s.unit
          AND rate.effective_from <= s.opens AND (rate.effective_to IS NULL OR rate.effective_to > s.opens)
      )
      GROUP BY f.id, p.previous
    ), occupied AS (
      SELECT b.id, b.previous, range_agg(tstzrange(r.booked_start_at, r.booked_end_at, '[)')) AS booked,
        count(DISTINCT r.id)::int AS reservations
      FROM bookable b JOIN public.tblreservation_items item ON item.facility_id = b.id
      JOIN public.tblreservations r ON r.id = item.reservation_id
      WHERE r.booked_start_at < ${ends} AND r.booked_end_at > ${previous}
        AND r.reservation_status IN ('confirmed', 'checked_in', 'checked_out')
        AND ${rateUnit(Prisma.sql`item.rate_unit`)} <> 'add_on'
        AND tstzrange(r.booked_start_at, r.booked_end_at, '[)') && b.available
        ${analyticsWhere(scope)}
      GROUP BY b.id, b.previous
    )
    SELECT f.id::text, f.name, b.previous,
      (SELECT sum(extract(epoch FROM upper(part) - lower(part)))::float8 FROM unnest(b.available) part) AS available,
      coalesce((SELECT sum(extract(epoch FROM upper(part) - lower(part)))::float8
        FROM unnest(b.available * occupied.booked) part), 0) AS booked,
      coalesce(occupied.reservations, 0) AS reservations
    FROM bookable b JOIN inventory f ON f.id = b.id
    LEFT JOIN occupied ON occupied.id = b.id AND occupied.previous = b.previous
    ORDER BY f.name, f.id, b.previous
  `
}
