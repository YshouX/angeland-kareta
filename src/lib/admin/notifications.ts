import { bookingDetailsUrl } from '@/app/admin/reservations/booking-filters'
import { requestUrl } from '@/app/admin/reservation-requests/request-filters'
import { customerDb } from '@/lib/customer/db'
import { financialFields } from '@/lib/customer/reservations'
import { reservationMoney } from '@/lib/customer/reservation-payment'
import { adminDatabase } from './database'
import { adminPaymentHref, defaultAdminPaymentFilters } from './payment-filters'
import type { NotificationFeed, NotificationItem } from './notification-feed'
import { canUse, getWorkspaceActor, type WorkspaceActor } from './staff-auth'

const pageSize = 25
const reservationKinds = ['booking', 'change', 'extension', 'cancellation']
const balanceStatuses = ['confirmed', 'checked_in', 'checked_out']

export async function notificationActor() {
  const actor = await getWorkspaceActor()
  return actor && (actor.administrator || !actor.temporary) ? actor : null
}

export function notificationTopics(actor: WorkspaceActor) {
  return [
    ...(canUse(actor, 'reservations.view') ? ['reservations'] : []),
    ...(canUse(actor, 'payments.view') ? ['payments'] : []),
  ]
}

async function scope(actor: WorkspaceActor) {
  const topics = notificationTopics(actor)
  const kinds = [
    ...(topics.includes('reservations') ? reservationKinds : []),
    ...(topics.includes('payments') ? ['payment', 'balance'] : []),
  ]
  if (!topics.includes('payments')) return { kinds, due: [] }
  const candidates = await customerDb().reservation.findMany({
    where: { reservationStatus: { in: balanceStatuses }, adminNotifications: { some: { kind: 'balance' } } },
    select: { id: true, bookedStartAt: true, bookedEndAt: true, ...financialFields },
  })
  const due = candidates.flatMap(booking => {
    const money = reservationMoney(booking)
    return money.balance !== null && money.balance > 0 && !money.pending ? [String(booking.id)] : []
  })
  return { kinds, due }
}

// Both reads and mutations use this scope, including the live balance check.
const eligible = `
  FROM public.tbladmin_notifications n
  WHERE n.kind = ANY($2::text[]) AND (n.kind <> 'balance' OR n.source_id = ANY($3::bigint[]))
`

type FeedRow = Omit<NotificationItem, 'href'> & { sourceId: string; reservationId: string }

function notificationHref(item: FeedRow) {
  if (item.kind === 'booking') return bookingDetailsUrl({ status: item.pending ? 'pending' : 'history', q: '', page: 1 }, item.sourceId)
  if (item.kind === 'balance') return adminPaymentHref({ ...defaultAdminPaymentFilters, tab: 'balances' }, { reservation: item.reservationId })
  if (item.kind === 'payment' || item.kind === 'cash' || item.kind === 'proof') return adminPaymentHref(defaultAdminPaymentFilters, { payment: item.sourceId })
  return requestUrl({}, { review: item.kind + '-' + item.sourceId })
}

export async function loadAdminNotifications(actor: WorkspaceActor, unreadOnly: boolean, before: bigint | null): Promise<NotificationFeed> {
  const { kinds, due } = await scope(actor)
  if (!kinds.length) return { items: [], unread: 0, pending: 0, latest: null, next: null }
  const { rows: [result] } = await adminDatabase().query<{
    items: FeedRow[]; unread: number; pending: number; latest: string | null
  }>(`
    WITH scoped AS (
      SELECT n.id, n.source_id, n.kind, n.reservation_id, n.created_at ${eligible}
    ), feed AS (
      SELECT n.*, seen.notification_id IS NULL AS unread, coalesce(CASE n.kind
        WHEN 'booking' THEN r.reservation_status = 'pending'
        WHEN 'balance' THEN true
        WHEN 'payment' THEN p.payment_status = 'pending' AND lower(btrim(p.payment_method)) <> 'paymongo'
          AND coalesce(lower(btrim(p.verification_source)), '') <> 'paymongo'
        WHEN 'extension' THEN e.extension_status = 'pending'
        ELSE request.request_status = 'pending' END, false) AS pending
      FROM scoped n
      JOIN public.tblreservations r ON r.id = n.reservation_id
      LEFT JOIN public.tbladmin_notification_reads seen ON seen.notification_id = n.id AND seen.user_id = $1
      LEFT JOIN public.tblpayments p ON n.kind = 'payment' AND p.id = n.source_id
      LEFT JOIN public.tblreservation_extensions e ON n.kind = 'extension' AND e.id = n.source_id
      LEFT JOIN public.tblreservation_change_requests request ON n.kind IN ('change','cancellation') AND request.id = n.source_id
    ), page AS (
      SELECT * FROM feed
      WHERE (NOT $4::boolean OR unread) AND ($5::bigint IS NULL OR (created_at, id) < (
        SELECT created_at, id FROM public.tbladmin_notifications
        WHERE id = $5 AND kind = ANY($2::text[])
      ))
      ORDER BY created_at DESC, id DESC LIMIT $6
    )
    SELECT (SELECT count(*)::int FROM feed WHERE unread) AS unread,
      (SELECT count(*)::int FROM feed WHERE pending) AS pending,
      (SELECT max(id)::text FROM feed) AS latest,
      coalesce(jsonb_agg(jsonb_build_object(
        'id', f.id::text, 'sourceId', f.source_id::text, 'reservationId', f.reservation_id::text,
        'kind', CASE WHEN proof.payment_id IS NOT NULL THEN 'proof'
          WHEN lower(btrim(p.payment_method)) = 'cash' THEN 'cash' ELSE f.kind END,
        'customer', concat_ws(' ', c.first_name, c.last_name),
        'reference', CASE WHEN f.kind = 'payment' THEN coalesce(nullif(p.reference_number, ''), 'PAY-' || f.source_id) ELSE r.reference_code END,
        'reservationReference', r.reference_code, 'createdAt', f.created_at, 'unread', f.unread, 'pending', f.pending,
        'verified', coalesce(p.payment_status = 'verified', false)
      ) ORDER BY f.created_at DESC, f.id DESC), '[]'::jsonb) AS items
    FROM page f
    JOIN public.tblreservations r ON r.id = f.reservation_id
    JOIN public.tblcustomers c ON c.id = r.customer_id
    LEFT JOIN public.tblpayments p ON f.kind = 'payment' AND p.id = f.source_id
    LEFT JOIN public.tblpayment_proofs proof ON proof.payment_id = p.id
  `, [actor.id, kinds, due, unreadOnly, before, pageSize + 1])
  const items = result.items.slice(0, pageSize).map(row => {
    const { sourceId, reservationId, ...item } = row
    return { ...item, href: notificationHref({ ...item, sourceId, reservationId }) }
  })
  return { ...result, items, next: result.items.length > pageSize ? items.at(-1)!.id : null }
}

export async function markAdminNotifications(actor: WorkspaceActor, selection: { id: bigint } | { through: bigint }) {
  const { kinds, due } = await scope(actor)
  if (!kinds.length) return false
  const one = 'id' in selection
  const { rows: [result] } = await adminDatabase().query<{ found: boolean }>(`
    WITH targets AS (
      SELECT n.id ${eligible} AND (CASE WHEN $5::boolean THEN n.id = $4 ELSE n.id <= $4 END)
    ), added AS (
      INSERT INTO public.tbladmin_notification_reads (user_id, notification_id)
      SELECT $1::bigint,id FROM targets ORDER BY id ON CONFLICT DO NOTHING RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM targets) AS found,
      CASE WHEN EXISTS (SELECT 1 FROM added) THEN pg_notify('angeland_ops_notifications', 'user:' || ($1::bigint)::text) END
  `, [actor.id, kinds, due, one ? selection.id : selection.through, one])
  return result.found || !one
}
