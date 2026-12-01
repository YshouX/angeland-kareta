import { Prisma } from '@/generated/prisma/client'
import { requireAdministrator } from '@/lib/admin/auth'
import { customerDb } from '@/lib/customer/db'
import { auditDateWindow, type AuditFilters, type auditModules, type auditRoles } from './audit-filters'
import { auditDetails, auditText } from './audit-details'

const labels = {
  auth_signed_in: 'Signed in', auth_signed_out: 'Signed out', auth_sign_in_failed: 'Sign-in failed', auth_password_reset: 'Password reset',
  auth_google_linked: 'Google sign-in linked',
  reservation_submitted: 'Reservation submitted', reservation_confirmed: 'Reservation confirmed', reservation_rejected: 'Reservation rejected',
  walk_in_reservation_created: 'Walk-in reservation created', walk_in_checked_in: 'Walk-in arrival recorded',
  reservation_cancelled: 'Reservation cancelled', reservation_request_submitted: 'Reservation request submitted',
  reservation_request_edited: 'Reservation request edited', reservation_request_withdrawn: 'Reservation request withdrawn',
  reservation_request_reviewed: 'Reservation request reviewed', reservation_request_applied: 'Reservation changes applied',
  reservation_extension_reviewed: 'Extension request reviewed', reservation_facility_replaced: 'Reserved facility replaced',
  payment_proof_submitted: 'Payment proof submitted', payment_proof_verified: 'Payment approved', payment_proof_rejected: 'Payment rejected',
  cash_payment_verified: 'Cash payment recorded', cash_payment_requested: 'Cash payment requested',
  paymongo_checkout_verified: 'PayMongo payment verified', paymongo_checkout_rejected: 'PayMongo payment failed', paymongo_checkout_voided: 'PayMongo checkout expired',
  customer_registered: 'Customer registered', customer_profile_updated: 'Customer profile updated', customer_account_enabled: 'Customer account enabled',
  customer_account_disabled: 'Customer account disabled', facility_created: 'Facility created', facility_updated: 'Facility updated',
  staff_role_assigned: 'Staff role assigned', staff_role_changed: 'Staff role changed', staff_role_removed: 'Staff role removed',
  staff_account_created: 'Staff account created', staff_profile_updated: 'Staff information updated',
  staff_account_enabled: 'Staff account enabled', staff_account_disabled: 'Staff account disabled',
  staff_password_reset_initiated: 'Staff password reset initiated', staff_account_role_updated: 'Staff account role updated',
  staff_role_created: 'Staff role created', staff_role_permissions_updated: 'Staff role permissions updated',
  staff_role_permissions_undone: 'Staff role permissions restored',
} as const

export function auditActionLabel(action: string) {
  return Object.hasOwn(labels, action) ? labels[action as keyof typeof labels] :
    /^[a-z][a-z0-9_ ]{0,99}$/.test(action) ? action.replaceAll('_', ' ').replace(/\b\w/g, first => first.toUpperCase()) : 'Activity recorded'
}

const photoScope = Prisma.sql`coalesce(a.details->'after'->>'placement_type', a.details->'before'->>'placement_type')`
const before = Prisma.sql`a.details->'before'`
const after = Prisma.sql`a.details->'after'`
const isWebsiteCopy = Prisma.sql`(${after}->'website_copy') IS DISTINCT FROM (${before}->'website_copy')`
const recordedRole = Prisma.sql`coalesce(a.actor_role, CASE
  WHEN a.user_id IS NOT NULL THEN public.angeland_audit_actor_role(a.user_id)
  WHEN a.action LIKE 'paymongo_checkout_%' THEN 'system' END)`
const moduleKey = Prisma.sql`CASE
  WHEN a.entity_name = 'authentication' THEN 'authentication'
  WHEN a.entity_name IN ('tblreservations', 'tblreservation_items', 'tblreservation_change_requests', 'tblreservation_extensions', 'tblreservation_status_history') THEN 'reservations'
  WHEN a.entity_name = 'tblpayments' THEN 'payments'
  WHEN a.entity_name IN ('tblcustomers', 'tblusers') THEN 'customers'
  WHEN a.entity_name IN ('tblfacilities', 'tblfacility_rates') OR ${photoScope} = 'facility_photo' THEN 'facilities'
  WHEN a.entity_name IN ('tblmedia_placements', 'tblresort_map_areas') OR (a.entity_name = 'tblresort_settings' AND ${isWebsiteCopy}) THEN 'website'
  WHEN a.entity_name IN ('tblstaff_roles', 'tblstaff_profiles', 'tblroles') THEN 'staff'
  WHEN a.entity_name = 'tblresort_settings' THEN 'settings'
  WHEN a.entity_name = 'database' THEN 'database' ELSE 'system' END`

const action = Prisma.sql`CASE
  WHEN a.entity_name = 'tblresort_settings' AND ${isWebsiteCopy} THEN 'Website copy published'
  WHEN a.entity_name = 'tblresort_settings' THEN 'Resort settings updated'
  WHEN a.entity_name = 'tblmedia_placements' THEN CASE
    WHEN coalesce(${after}->>'published_asset_id', '') = '' AND (${before}->>'published_asset_id') IS NOT NULL THEN 'Photo removed'
    WHEN (${after}->>'published_asset_id') IS NOT NULL AND (${before}->>'published_asset_id') IS NULL THEN 'Photo published'
    WHEN (${after}->>'published_asset_id') IS DISTINCT FROM (${before}->>'published_asset_id') THEN 'Photo replaced or cropped'
    WHEN (${after}->>'display_order') IS DISTINCT FROM (${before}->>'display_order') THEN 'Photo reordered'
    WHEN (${after}->>'published_alt_text') IS DISTINCT FROM (${before}->>'published_alt_text') THEN 'Photo description updated'
    WHEN (${after}->>'facility_cover') IS DISTINCT FROM (${before}->>'facility_cover') THEN 'Facility cover updated'
    ELSE 'Photo placement updated' END
  WHEN a.action = 'facility_updated' AND jsonb_typeof(a.details->'rates') = 'array' AND a.details->'rates' <> '[]'::jsonb THEN 'Facility rates updated'
  WHEN a.action = 'facility_updated' AND (${after}->>'status') IS DISTINCT FROM (${before}->>'status') THEN 'Facility status updated'
  ELSE CASE a.action ${Prisma.join(Object.entries(labels).map(([key, label]) => Prisma.sql`WHEN ${key} THEN ${label}`), ' ')}
    ELSE CASE WHEN a.action ~ '^[a-z][a-z0-9_ ]{0,99}$' THEN initcap(replace(a.action, '_', ' ')) ELSE 'Activity recorded' END END END`

const result = Prisma.sql`CASE WHEN a.action IN ('auth_sign_in_failed', 'paymongo_checkout_rejected') THEN 'failed'
  WHEN a.action IN (${Prisma.join([...Object.keys(labels), 'insert', 'update', 'delete'])}) THEN 'successful' ELSE NULL END`

// These expressions are made exclusively from fixed SQL columns. Validate a legacy text record ID before a cast.
function numeric(value: Prisma.Sql) {
  return Prisma.sql`CASE WHEN ${value} ~ '^[1-9][0-9]{0,18}$'
    AND (length(${value}) < 19 OR (${value}) COLLATE "C" <= '9223372036854775807') THEN (${value})::bigint END`
}
const id = numeric(Prisma.sql`a.record_id`)
const joins = Prisma.sql`FROM public.tblaudit_logs a
  LEFT JOIN public.tblusers u ON u.id = a.user_id
  LEFT JOIN public.tblpayments p ON a.entity_name = 'tblpayments' AND p.id = ${id}
  LEFT JOIN public.tblreservation_extensions pe ON pe.id = p.extension_id
  LEFT JOIN public.tblreservation_extensions e ON a.entity_name = 'tblreservation_extensions' AND e.id = ${id}
  LEFT JOIN public.tblreservation_change_requests c ON a.entity_name = 'tblreservation_change_requests' AND c.id = ${id}
  LEFT JOIN public.tblreservation_items i ON a.entity_name = 'tblreservation_items' AND i.id = ${id}
  LEFT JOIN public.tblreservations r ON r.id = coalesce(CASE WHEN a.entity_name = 'tblreservations' THEN ${id} END,
    p.reservation_id, pe.reservation_id, e.reservation_id, c.reservation_id, i.reservation_id, ${numeric(Prisma.sql`a.details->>'reservation_id'`)})
  LEFT JOIN public.tblfacilities f ON f.id = coalesce(CASE WHEN a.entity_name IN ('tblfacilities', 'tblfacility_rates') THEN CASE
      WHEN a.entity_name = 'tblfacilities' THEN ${id} ELSE ${numeric(Prisma.sql`a.details->>'facility_id'`)} END END,
    ${numeric(Prisma.sql`coalesce(${after}->>'facility_id', ${before}->>'facility_id')`)})`

const actor = Prisma.sql`coalesce(nullif(btrim(u.display_name), ''), CASE WHEN a.user_id IS NOT NULL THEN 'User #' || a.user_id::text
  WHEN a.action = 'auth_sign_in_failed' THEN 'Unverified sign-in' WHEN ${recordedRole} = 'system' THEN 'System' ELSE 'Actor unavailable' END)`
const paymentReference = Prisma.sql`coalesce(nullif(btrim(p.reference_number), ''), 'PAY-' || p.id::text)`

function conditions(filters: AuditFilters) {
  // The placement event describes publication. Its internal asset insert is not a second activity.
  const rules = [Prisma.sql`a.entity_name <> 'tblmedia_assets'`]
  const dates = auditDateWindow(filters)
  if (dates) rules.push(Prisma.sql`a.created_at >= ${dates.start} AND a.created_at < ${dates.end}`)
  if (filters.role) rules.push(Prisma.sql`${recordedRole} = ${filters.role}`)
  if (filters.actor) rules.push(Prisma.sql`(a.user_id = ${BigInt(filters.actor)} OR
    (a.entity_name IN ('tblstaff_profiles', 'tblstaff_roles') AND a.record_id = ${filters.actor}))`)
  if (filters.module) rules.push(Prisma.sql`${moduleKey} = ${filters.module}`)
  if (filters.result) rules.push(Prisma.sql`${result} = ${filters.result}`)
  if (filters.q) rules.push(Prisma.sql`strpos(lower(concat_ws(' ', ${actor}, ${action}, a.record_id, 'AUD-' || a.id::text, r.reference_code,
    ${paymentReference}, f.name)), lower(${filters.q})) > 0`)
  return Prisma.join(rules, ' AND ')
}

export type AuditRow = { id: string; at: Date; actor: string; role: keyof typeof auditRoles | null; action: string;
  module: keyof typeof auditModules; result: 'successful' | 'failed' | null; reference: string | null }
const columns = Prisma.sql`a.id::text AS id, a.created_at AS at, ${actor} AS actor, ${recordedRole} AS role,
  ${action} AS action, ${moduleKey} AS module, ${result} AS result, coalesce(${paymentReference}, r.reference_code, f.name, a.record_id) AS reference`
const safeRow = ({ id, at, actor, role, action, module: area, result, reference }: AuditRow): AuditRow =>
  ({ id, at, actor: auditText(actor), role, action, module: area, result, reference: reference ? auditText(reference) : null })

export async function loadAuditLog(filters: AuditFilters) {
  await requireAdministrator()
  return customerDb().$transaction(async db => {
    const where = conditions(filters)
    const [total] = await db.$queryRaw<{ count: bigint }[]>`SELECT count(*) AS count ${joins} WHERE ${where}`
    const count = Number(total.count)
    const pageSize = 20
    const pages = Math.max(1, Math.ceil(count / pageSize))
    const page = Math.min(filters.page, pages)
    const rows = await db.$queryRaw<AuditRow[]>`SELECT ${columns} ${joins} WHERE ${where}
      ORDER BY a.created_at DESC, a.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`
    return { rows: rows.map(safeRow), count, page, pages }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function loadAuditActivity(activity: bigint) {
  await requireAdministrator()
  const [row] = await customerDb().$queryRaw<(AuditRow & { rawAction: string; entity: string; detail: unknown;
    reservation: string | null; reservationStatus: string | null; bookingChannel: string | null; payment: string | null; facility: string | null })[]>`
    SELECT ${columns}, a.action AS "rawAction", a.entity_name AS entity, a.details AS detail,
      r.reference_code AS reservation, r.reservation_status AS "reservationStatus", r.booking_channel AS "bookingChannel",
      p.id::text AS payment, f.id::text AS facility
    ${joins} WHERE a.id = ${activity} AND a.entity_name <> 'tblmedia_assets'`
  if (!row) return null
  return { ...safeRow(row), changes: auditDetails(row.rawAction, row.entity, row.detail),
    links: [
      ...(row.reservation && auditText(row.reservation) === row.reservation && row.bookingChannel === 'online' ? [{ label: 'View reservation', href: '/admin/reservations?' + new URLSearchParams({
        q: row.reservation, status: row.reservationStatus === 'pending' ? 'pending' : 'history',
      }) }] : []),
      ...(row.payment ? [{ label: 'View payment', href: '/admin/payment-reviews?payment=' + row.payment }] : []),
      ...(row.facility ? [{ label: 'View facility', href: '/admin/facilities/' + row.facility }] : []),
    ] }
}
