import { adminDatabase } from '@/lib/admin/database'
import type { NotificationTone, PanelFeed, PanelNotification } from '@/lib/shared/notification-panel'
import { pesos } from './balance'
import { amountInCents, customerPaymentLabels, customerTransactionLabel, methodLabel, paymentHref, paymentReference } from './payment-options'
import { dateText, requestLabels, requestStatusLabel, reservationsPath, reservationStatusLabel, type RequestType } from './reservation-options'

type Owner = { customerId: string; userId: string }
type EventRow = {
  id: string
  kind: 'submitted' | 'booking' | RequestType | 'payment'
  state: string
  sourceId: string
  reservationId: string
  reference: string
  bookingStatus: string
  facility: string | null
  createdAt: string
  unread: boolean
  reason: string | null
  visit: string | null
  amount: string | null
  currency: string | null
  method: string | null
  verification: string | null
  paymentReference: string | null
  proof: boolean
}

const pageSize = 25

// Restrict the source rows before projecting events. Reads and writes use the same ownership scope.
const events = `
  WITH owned AS MATERIALIZED (
    SELECT id, reference_code, reservation_status, booking_channel, booked_start_at, created_at
    FROM public.tblreservations WHERE customer_id = $1
  ), extensions AS (
    SELECT e.* FROM public.tblreservation_extensions e JOIN owned r ON r.id = e.reservation_id
  ), events AS MATERIALIZED (
    SELECT 'submitted-' || r.id AS id, 'submitted'::text AS kind, r.id AS source_id, r.id AS reservation_id,
      r.reservation_status::text AS state, r.created_at, NULL::text AS reason, r.booked_start_at AS visit
    FROM owned r WHERE r.booking_channel = 'online'
    UNION ALL
    SELECT 'booking-' || h.id, 'booking', h.id, r.id, h.new_status, h.changed_at,
      CASE WHEN h.new_status IN ('rejected', 'cancelled') THEN h.change_reason END, r.booked_start_at
    FROM owned r JOIN public.tblreservation_status_history h ON h.reservation_id = r.id
    WHERE h.new_status IN ('confirmed', 'rejected', 'cancelled')
    UNION ALL
    SELECT q.request_type || '-' || q.id || '-' || q.request_status, q.request_type, q.id, r.id, q.request_status,
      coalesce(q.reviewed_at, q.created_at), q.review_reason, q.requested_start_at
    FROM owned r JOIN public.tblreservation_change_requests q ON q.reservation_id = r.id AND q.requested_by = $2
    WHERE q.request_type IN ('change', 'cancellation') AND q.request_status IN ('pending', 'approved', 'rejected')
    UNION ALL
    SELECT 'extension-' || e.id || '-' || e.extension_status, 'extension', e.id, e.reservation_id, e.extension_status,
      coalesce(e.approved_at, review.created_at, e.created_at), review.reason, e.requested_end_at
    FROM extensions e
    LEFT JOIN LATERAL (
      SELECT a.created_at, a.details->>'reason' AS reason FROM public.tblaudit_logs a
      WHERE a.entity_name = 'tblreservation_extensions' AND a.action = 'reservation_extension_reviewed'
        AND a.record_id = e.id::text ORDER BY a.id DESC LIMIT 1
    ) review ON e.extension_status = 'rejected'
    WHERE e.extension_status IN ('pending', 'approved', 'rejected')
    UNION ALL
    SELECT 'payment-' || p.id || '-' || p.payment_status, 'payment', p.id, coalesce(p.reservation_id, e.reservation_id),
      p.payment_status, coalesce(p.verified_at, p.payment_date, p.created_at), p.rejection_reason, NULL::timestamptz
    FROM public.tblpayments p
    LEFT JOIN extensions e ON e.id = p.extension_id
    WHERE (p.reservation_id IN (SELECT id FROM owned) OR e.id IS NOT NULL)
      AND p.payment_status IN ('pending', 'verified', 'rejected')
      AND (p.payment_status <> 'pending' OR (p.provider_checkout_id IS NULL AND lower(btrim(p.payment_method)) <> 'paymongo'))
  )
`

function toneFor(state: string): NotificationTone {
  if (['confirmed', 'approved', 'checked_in', 'checked_out', 'verified'].includes(state)) return 'green'
  if (['rejected', 'cancelled'].includes(state)) return 'red'
  return 'amber'
}

function describe(row: EventRow): PanelNotification {
  const { id, kind, state, createdAt, unread } = row
  const tone = toneFor(state)
  const reservation = reservationsPath + '/' + row.reservationId
  const detail = row.reason?.trim() || undefined
  const visit = row.visit ? dateText(new Date(row.visit)) : undefined
  const description = [row.reference, row.facility, visit].filter(Boolean).join(' · ')
  const item = { id, createdAt, unread, tone, description, detail, href: reservation }
  if (kind === 'payment') {
    const record = { paymentMethod: row.method ?? '', paymentStatus: state, verificationSource: row.verification }
    const title = customerTransactionLabel(record, row.proof)
    const cash = methodLabel(record) === 'Cash'
    const cents = row.currency?.trim() === 'PHP' ? amountInCents(row.amount) : null
    const amount = cents !== null ? pesos(cents) : [row.currency?.trim(), row.amount].filter(Boolean).join(' ')
    return {
      ...item, kind: state === 'verified' ? 'confirmed' : cash ? 'cash' : row.proof ? 'proof' : 'payment', title,
      description: [paymentReference({ id: row.sourceId, referenceNumber: row.paymentReference }), row.reference, row.facility, amount].filter(Boolean).join(' · '),
      detail: title === customerPaymentLabels.cashDue ? 'Pay at the resort and give staff your reservation reference.' : detail,
      href: paymentHref(undefined, { payment: row.sourceId }),
    }
  }
  if (kind === 'submitted' || kind === 'booking') {
    return {
      ...item, kind: 'booking', title: 'Reservation ' + (kind === 'submitted' ? 'submitted' : state),
      status: kind === 'submitted' ? { label: reservationStatusLabel(state), tone } : undefined,
    }
  }
  const requestKey = kind + '-' + row.sourceId
  return {
    ...item, kind, title: requestLabels[kind] + ' request ' + (state === 'pending' ? 'received' : state),
    status: state === 'pending' ? { label: requestStatusLabel(state), tone } : undefined,
    detail: detail ?? (state === 'pending' ? 'Your current booking stays the same until the resort reviews your request.'
      : state === 'approved' && row.bookingStatus === 'pending' ? 'Your booking is still pending.' : undefined),
    href: reservationsPath + '?tab=requests&request=' + requestKey + '#' + requestKey,
  }
}

export function validNotificationKey(value: unknown): value is string {
  return typeof value === 'string' && /^(submitted|booking|change|extension|cancellation|payment)-[1-9]\d{0,18}(?:-[a-z_]+)?$/.test(value)
}

export function validNotificationTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.slice(0, 23) + 'Z'
}

export async function loadCustomerNotifications(owner: Owner, unreadOnly: boolean, before: string | null): Promise<PanelFeed<PanelNotification>> {
  const [timestamp, key] = before?.split('|') ?? []
  const cursor = validNotificationTimestamp(timestamp) && validNotificationKey(key) ? [timestamp, key] : [null, null]
  const { rows: [result] } = await adminDatabase().query<{ items: EventRow[]; unread: number; latest: string }>(`
    ${events}, feed AS (
      SELECT e.*, receipt.notification_key IS NULL AS unread
      FROM events e LEFT JOIN public.tblcustomer_notification_reads receipt
        ON receipt.customer_id = $1 AND receipt.notification_key = e.id
    ), page AS (
      SELECT * FROM feed
      WHERE (NOT $3::boolean OR unread)
        AND ($4::timestamptz IS NULL OR (created_at, id) < ($4::timestamptz, $5::text))
      ORDER BY created_at DESC, id DESC LIMIT $6
    )
    SELECT (SELECT count(*)::int FROM feed WHERE unread) AS unread, to_char(statement_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS latest,
      coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id, 'kind', e.kind, 'state', e.state, 'createdAt', to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'unread', e.unread,
        'sourceId', e.source_id::text, 'reservationId', e.reservation_id::text,
        'reference', r.reference_code, 'bookingStatus', r.reservation_status, 'reason', e.reason,
        'visit', e.visit, 'facility', facilities.name,
        'amount', p.amount::text, 'currency', p.currency, 'method', p.payment_method, 'verification', p.verification_source,
        'paymentReference', p.reference_number, 'proof', proof.payment_id IS NOT NULL
      ) ORDER BY e.created_at DESC, e.id DESC), '[]'::jsonb) AS items
    FROM page e JOIN owned r ON r.id = e.reservation_id
    LEFT JOIN public.tblpayments p ON e.kind = 'payment' AND p.id = e.source_id
    LEFT JOIN public.tblpayment_proofs proof ON proof.payment_id = p.id
    LEFT JOIN LATERAL (
      SELECT f.name FROM public.tblreservation_items i JOIN public.tblfacilities f ON f.id = i.facility_id
      WHERE i.reservation_id = r.id AND i.rate_unit <> 'add_on' ORDER BY i.id LIMIT 1
    ) facilities ON true
  `, [owner.customerId, owner.userId, unreadOnly, ...cursor, pageSize + 1])
  const items = result.items.slice(0, pageSize).map(describe)
  const last = items.at(-1)
  const next = last && result.items.length > pageSize ? last.createdAt + '|' + last.id : null
  return { items, unread: result.unread, latest: result.latest, next }
}

export async function markCustomerNotifications(owner: Owner, selection: { id: string } | { through: string }) {
  const id = 'id' in selection ? selection.id : null
  const through = 'through' in selection ? selection.through : null
  const { rows: [result] } = await adminDatabase().query<{ found: boolean }>(`
    ${events}, targets AS (
      SELECT id FROM events WHERE ($3::text IS NOT NULL AND id = $3)
        OR ($4::timestamptz IS NOT NULL AND created_at <= $4)
    ), added AS (
      INSERT INTO public.tblcustomer_notification_reads (customer_id, notification_key)
      SELECT $1, id FROM targets ORDER BY id ON CONFLICT DO NOTHING RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM targets) AS found,
      CASE WHEN EXISTS (SELECT 1 FROM added) THEN pg_notify('angeland_customer_booking', 'read:' || ($1::bigint)::text) END
  `, [owner.customerId, owner.userId, id, through])
  return result.found || id === null
}
