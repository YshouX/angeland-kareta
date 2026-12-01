import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { financialFields } from '@/lib/customer/reservations'
import type { RequestType } from '@/lib/customer/reservation-options'
import type { readRequestFilters } from '@/app/admin/reservation-requests/request-filters'

export type RequestRow = {
  id: bigint; booking_id: bigint; kind: RequestType; status: string; submitted: Date; revision: bigint;
  reference: string; customer: string; proposed_start: Date | null; proposed_end: Date | null;
  pax: number | null; replacement: string | null; reason: string | null;
  hours: string | null; charge: string | null; currency: string | null; previous_end: Date | null;
  reviewed_at: Date | null; reviewed_by: bigint | null; review_reason: string | null;
}

const requests = Prisma.sql`
  WITH requests AS (
    SELECT q.id, q.reservation_id AS booking_id, q.request_type AS kind, q.request_status AS status, q.revision,
      q.created_at AS submitted, q.requested_start_at AS proposed_start, q.requested_end_at AS proposed_end,
      q.requested_guest_count AS pax, f.name AS replacement, q.request_reason AS reason,
      NULL::text AS hours, NULL::text AS charge, NULL::text AS currency,
      NULL::timestamptz AS previous_end, q.reviewed_at, q.reviewed_by, q.review_reason
    FROM public.tblreservation_change_requests q
    LEFT JOIN public.tblfacilities f ON f.id = q.requested_facility_id
    UNION ALL
    SELECT q.id, q.reservation_id, 'extension', q.extension_status, q.revision, q.created_at,
      NULL, q.requested_end_at, NULL, NULL, q.request_reason, q.additional_hours::text,
      q.extension_amount::text, q.currency::text, q.previous_end_at, q.approved_at, NULL, NULL
    FROM public.tblreservation_extensions q
  ), entries AS (
    SELECT requests.*, r.reference_code AS reference,
      concat_ws(' ', c.first_name, NULLIF(c.middle_name, ''), c.last_name, NULLIF(c.suffix, '')) AS customer
    FROM requests
    JOIN public.tblreservations r ON r.id = requests.booking_id
    JOIN public.tblcustomers c ON c.id = r.customer_id
  )
`

const pageSize = 15

export async function loadRequestQueue(filters: ReturnType<typeof readRequestFilters>) {
  const db = customerDb()
  const conditions = Prisma.sql`
    WHERE (${filters.status} = '' OR status = ${filters.status})
      AND (${filters.type} = '' OR kind = ${filters.type})
      AND (${filters.q} = '' OR strpos(lower(concat_ws(' ', kind || '-' || id, reference, customer)), lower(${filters.q})) > 0)
  `
  const [{ count, total }] = await db.$queryRaw<{ count: number; total: number }[]>`
    ${requests} SELECT count(*) FILTER (${conditions})::int AS count, count(*)::int AS total FROM entries
  `
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const page = Math.min(filters.page, pages)
  const rows = count ? await db.$queryRaw<RequestRow[]>`
    ${requests} SELECT * FROM entries ${conditions}
    ORDER BY submitted DESC, kind, id DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  ` : []
  return { rows, count, total, page, pages }
}

export async function loadRequestDetail(type: RequestType, id: bigint) {
  const db = customerDb()
  const [request] = await db.$queryRaw<RequestRow[]>`
    ${requests} SELECT * FROM entries WHERE kind = ${type} AND id = ${id}
  `
  if (!request) return null
  const [booking, reviewer, audit] = await Promise.all([
    db.reservation.findUnique({ where: { id: request.booking_id }, select: {
      ...financialFields, reservationStatus: true, bookedStartAt: true, bookedEndAt: true, guestCount: true,
    } }),
    request.reviewed_by !== null ? db.user.findUnique({
      where: { id: request.reviewed_by }, select: { displayName: true },
    }) : null,
    type === 'extension' && (request.status === 'approved' || request.status === 'rejected') ? db.auditLog.findFirst({
      where: { entityName: 'tblreservation_extensions', recordId: id.toString(), action: 'reservation_extension_reviewed' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { createdAt: true, details: true, user: { select: { displayName: true } } },
    }) : null,
  ])
  if (!booking) return null
  const auditDetails = audit?.details
  const auditReason = auditDetails && typeof auditDetails === 'object' && !Array.isArray(auditDetails)
    && typeof auditDetails.reason === 'string' ? auditDetails.reason : null
  return {
    request, booking,
    reviewer: reviewer?.displayName ?? audit?.user?.displayName,
    reviewedAt: request.reviewed_at ?? audit?.createdAt,
    reviewReason: request.review_reason ?? auditReason,
  }
}
