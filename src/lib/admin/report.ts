import { requireWorkspace } from './staff-auth'
import { adminDatabase } from './database'
import { dateLabel, dateOffset, facilityIds, manila, type Filters, type ReportFacility, type ReportRange, type statuses } from './report-filters'

export type Status = keyof typeof statuses
export type Reservation = {
  id: string; reference: string; customer: string; facilities: string[];
  bookingDate: string; visitDate: string; visitEnd: string; pax: number | null; status: Status; channel: string
}
export type DashboardReport = {
  reservations: number; arrivals: number; pendingReservations: number; changes: number; cancellations: number; extensions: number; pendingPayments: number;
  payments: { currency: string; amount: string }[];
  recent: Reservation[];
  statuses: Partial<Record<Status, number>>;
  origins: { label: string | null; count: number }[];
  trend: { label: string; count: number }[];
}
type ReportRow = Omit<DashboardReport, 'trend'> & { totals: Record<string, number> }

export function trendBuckets(range: ReportRange, totals: Record<string, number>) {
  if (range.start === range.end) {
    return { width: 1, trend: Array.from({ length: 12 }, (_, i) => ({
      label: String(i * 2).padStart(2, '0') + ':00', count: totals[i] ?? 0,
    })) }
  }
  const span = Math.round((Date.parse(range.end) - Date.parse(range.start)) / 86400000) + 1
  const width = Math.ceil(span / 12)
  const trend = Array.from({ length: Math.ceil(span / width) }, (_, i) => {
    const first = dateOffset(range.start, i * width)
    const last = dateOffset(range.start, Math.min((i + 1) * width, span) - 1)
    const label = (date: string) => dateLabel(date, { day: 'numeric', month: 'short' })
    return { label: first === last ? label(first) : label(first) + ' – ' + label(last), count: totals[i] ?? 0 }
  })
  return { width, trend }
}

export async function loadDashboardReport(filters: Filters, range: ReportRange, today: string, facilities: ReportFacility[]) {
  await requireWorkspace('dashboard.view')
  const { width } = trendBuckets(range, {})
  const { rows: [row] } = await adminDatabase().query<ReportRow>(`
    WITH matches AS (
      SELECT r.id, r.customer_id, r.origin_location_id, r.reference_code, r.guest_count, r.reservation_status, r.booking_channel,
        r.created_at, r.booked_start_at, r.booked_end_at,
        (CASE WHEN $4 = 'booking' THEN r.created_at ELSE r.booked_start_at END) AT TIME ZONE $8 AS report_time
      FROM public.tblreservations r
      WHERE (CASE WHEN $4 = 'booking' THEN r.created_at ELSE r.booked_start_at END)
        >= ($1::date::timestamp AT TIME ZONE $8)
        AND (CASE WHEN $4 = 'booking' THEN r.created_at ELSE r.booked_start_at END)
        < (($2::date + 1)::timestamp AT TIME ZONE $8)
        AND ($5 = 'all' OR r.reservation_status = $5)
        AND ($6::bigint[] IS NULL OR EXISTS (
          SELECT 1 FROM public.tblreservation_items i WHERE i.reservation_id = r.id AND i.facility_id = ANY($6::bigint[])
        ))
    ), customer_locations AS (
      SELECT DISTINCT ON (m.customer_id)
        CASE WHEN btrim(l.city_municipality) <> '' AND btrim(l.province) <> ''
          THEN concat_ws(', ', btrim(l.city_municipality), btrim(l.province)) END AS label
      FROM matches m LEFT JOIN public.tbllocations l ON l.id = m.origin_location_id
      ORDER BY m.customer_id, m.created_at DESC, m.id DESC
    ), verified_payments AS (
      SELECT btrim(p.currency) AS currency, sum(p.amount)::text AS amount
      FROM public.tblpayments p LEFT JOIN public.tblreservation_extensions e ON e.id = p.extension_id
      WHERE p.payment_status = 'verified'
        AND EXISTS (SELECT 1 FROM matches m WHERE m.id = coalesce(p.reservation_id, e.reservation_id))
      GROUP BY 1
    ), recent AS (
      SELECT m.id, m.reference_code, m.created_at, m.booked_start_at, m.booked_end_at, m.guest_count, m.reservation_status, m.booking_channel,
        concat_ws(' ', c.first_name, nullif(btrim(c.middle_name), ''), c.last_name, nullif(btrim(c.suffix), '')) AS customer,
        ARRAY(SELECT f.name FROM (
          SELECT DISTINCT i.facility_id FROM public.tblreservation_items i WHERE i.reservation_id = m.id
        ) i JOIN public.tblfacilities f ON f.id = i.facility_id ORDER BY f.name, f.id) AS facilities
      FROM (SELECT * FROM matches ORDER BY created_at DESC, id DESC LIMIT 5) m
      JOIN public.tblcustomers c ON c.id = m.customer_id
    )
    SELECT
      (SELECT count(*)::int FROM matches) AS reservations,
      (SELECT count(*)::int FROM public.tblreservations
        WHERE (coalesce(checked_in_at, CASE WHEN reservation_status = 'checked_out' THEN booked_start_at END)
          AT TIME ZONE $8)::date = $3::date) AS arrivals,
      (SELECT count(*)::int FROM public.tblreservations WHERE reservation_status = 'pending') AS "pendingReservations",
      (SELECT count(*)::int FROM public.tblreservation_change_requests WHERE request_status = 'pending' AND request_type = 'change') AS changes,
      (SELECT count(*)::int FROM public.tblreservation_change_requests WHERE request_status = 'pending' AND request_type = 'cancellation') AS cancellations,
      (SELECT count(*)::int FROM public.tblreservation_extensions WHERE extension_status = 'pending') AS extensions,
      (SELECT count(*)::int FROM public.tblpayments WHERE payment_status = 'pending'
        AND lower(btrim(payment_method)) <> 'paymongo'
        AND lower(btrim(coalesce(verification_source, ''))) <> 'paymongo') AS "pendingPayments",
      coalesce((SELECT jsonb_agg(v ORDER BY (v.currency = 'PHP') DESC, v.currency) FROM verified_payments v), '[]'::jsonb) AS payments,
      coalesce((SELECT jsonb_object_agg(reservation_status, quantity) FROM
        (SELECT reservation_status, count(*)::int AS quantity FROM matches GROUP BY reservation_status) s), '{}'::jsonb) AS statuses,
      coalesce((SELECT jsonb_object_agg(bucket, quantity) FROM
        (SELECT CASE WHEN $1::date = $2::date THEN extract(hour FROM report_time)::int / 2
          ELSE (report_time::date - $1::date) / $7::int END AS bucket, count(*)::int AS quantity FROM matches GROUP BY 1) t), '{}'::jsonb) AS totals,
      coalesce((SELECT jsonb_agg(o ORDER BY o.count DESC, o.label NULLS LAST) FROM
        (SELECT label, count(*)::int FROM customer_locations GROUP BY label) o), '[]'::jsonb) AS origins,
      coalesce((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'reference', reference_code, 'customer', customer,
        'facilities', facilities, 'bookingDate', to_char(created_at AT TIME ZONE $8, 'YYYY-MM-DD'),
        'visitDate', to_char(booked_start_at AT TIME ZONE $8, 'YYYY-MM-DD'),
        'visitEnd', to_char(booked_end_at AT TIME ZONE $8, 'YYYY-MM-DD'),
        'pax', guest_count, 'status', reservation_status, 'channel', booking_channel) ORDER BY created_at DESC, id DESC)
        FROM recent), '[]'::jsonb) AS recent
  `, [range.start, range.end, today, filters.basis, filters.status, facilityIds(filters.facility, facilities), width, manila])
  const { totals, ...report } = row
  return { ...report, trend: trendBuckets(range, totals).trend }
}
