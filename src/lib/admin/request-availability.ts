import type { PoolClient } from 'pg'
import type { RequestType } from '@/lib/customer/reservation-options'

type Availability = { active: boolean; overlapping: boolean; rate: string | null; currency: string | null; capacity_ok: boolean; restriction: string | null }

export async function requestAvailability(client: Pick<PoolClient, 'query'>, type: RequestType, id: string): Promise<Availability | null> {
  const { rows: [result] } = await client.query<Availability>(`
    WITH proposal AS (
      SELECT q.reservation_id,
        coalesce(q.requested_start_at, r.booked_start_at) AS starts,
        coalesce(q.requested_end_at, r.booked_end_at) AS ends,
        q.requested_facility_id AS replacement, q.replaced_item_id AS replaced,
        coalesce(q.requested_guest_count, r.guest_count) AS pax,
        q.requested_start_at IS NOT NULL OR q.requested_end_at IS NOT NULL
          OR q.requested_facility_id IS NOT NULL AS check_window,
        q.requested_guest_count IS NOT NULL OR q.requested_facility_id IS NOT NULL AS check_capacity
      FROM public.tblreservation_change_requests q
      JOIN public.tblreservations r ON r.id = q.reservation_id
      WHERE $1 = 'change' AND q.id = $2 AND q.request_type = $1
      UNION ALL
      SELECT q.reservation_id, q.previous_end_at, q.requested_end_at, NULL, NULL, NULL, true, false
      FROM public.tblreservation_extensions q WHERE $1 = 'extension' AND q.id = $2
    ), facilities AS (
      SELECT DISTINCT f.id, f.operational_status, f.capacity,
        regexp_replace(lower(btrim(i.rate_unit)), '[[:space:]-]+', '_', 'g') AS unit
      FROM proposal p
      JOIN public.tblreservation_items i ON i.reservation_id = p.reservation_id
      JOIN public.tblfacilities f ON f.id = CASE WHEN i.id = p.replaced THEN p.replacement ELSE i.facility_id END
    )
    SELECT
      NOT p.check_window OR coalesce((SELECT bool_and(operational_status = 'active') FROM facilities), false) AS active,
      p.check_window AND EXISTS (
        SELECT 1 FROM public.tblreservation_items i
        WHERE i.facility_id IN (SELECT id FROM facilities) AND i.reservation_id <> p.reservation_id
          AND i.blocking_period && tstzrange(p.starts, p.ends, '[)')
      ) AS overlapping,
      NOT p.check_capacity OR coalesce((
        SELECT bool_and(capacity > 0 AND capacity IS NOT NULL) AND sum(capacity) >= p.pax
        FROM (SELECT DISTINCT id, capacity FROM facilities WHERE unit <> 'add_on') rentable
      ), false) AS capacity_ok,
      rate.amount::text AS rate, rate.currency,
      CASE WHEN p.check_window THEN (SELECT advisory FROM public.tblfacility_conditions c
        WHERE c.restrict_booking AND (c.facility_id IS NULL OR c.facility_id IN (SELECT id FROM facilities))
          AND c.starts_on <= ((p.ends - interval '1 microsecond') AT TIME ZONE 'Asia/Manila')::date
          AND c.ends_on >= (p.starts AT TIME ZONE 'Asia/Manila')::date ORDER BY c.id LIMIT 1) END AS restriction
    FROM proposal p
    LEFT JOIN LATERAL (
      SELECT rate.rate_amount AS amount, rate.currency
      FROM public.tblfacility_rates rate
      JOIN public.tblreservation_items replaced ON replaced.id = p.replaced
      WHERE rate.facility_id = p.replacement
        AND regexp_replace(lower(btrim(rate.rate_unit)), '[[:space:]-]+', '_', 'g')
          = regexp_replace(lower(btrim(replaced.rate_unit)), '[[:space:]-]+', '_', 'g')
        AND rate.effective_from <= p.starts AND (rate.effective_to IS NULL OR rate.effective_to > p.starts)
      ORDER BY rate.effective_from DESC, rate.id DESC LIMIT 1
    ) rate ON true
    WHERE p.check_window OR p.check_capacity
  `, [type, id])
  return result ?? null
}

export function availabilityError(result: Awaited<ReturnType<typeof requestAvailability>>) {
  if (!result) return ''
  if (result.restriction) return result.restriction
  if (!result.active) return 'A requested facility is no longer active.'
  if (result.overlapping) return 'A requested facility is unavailable for the proposed visit period.'
  if (!result.capacity_ok) return 'The proposed facilities no longer have enough capacity.'
  return ''
}
