import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { customerOnly, customerPrefix, oauthPrefix, passwordProvider } from '@/lib/customer/identity'
import { financialFields } from '@/lib/customer/reservations'
import type { CustomerFilters } from './customer-filters'

const pageSize = 15
const fullName = Prisma.sql`concat_ws(' ', c.first_name, nullif(c.middle_name, ''), c.last_name, nullif(c.suffix, ''))`
const password = Prisma.sql`EXISTS (SELECT 1 FROM public.tblauth_accounts a WHERE a.user_id=u.id AND a.provider=${passwordProvider} AND a.password_hash IS NOT NULL)`
const google = Prisma.sql`EXISTS (SELECT 1 FROM public.tblauth_accounts a WHERE a.user_id=u.id AND a.provider='google')`
type CustomerRow = {
  id: string; name: string; email: string | null; contact: string | null; status: string
  first_name: string; last_name: string
  password: boolean; google: boolean; reservations: number; lastVisit: Date | null
}

export async function loadAdminCustomers(filters: CustomerFilters) {
  const db = customerDb()
  const search = '%' + filters.q.replace(/[\\%_]/g, '\\$&').replace(/\s+/g, '%') + '%'
  const phone = /^[+\d().\s-]+$/.test(filters.q) ? filters.q.replace(/\D/g, '') : ''
  const scope = Prisma.sql`
    FROM public.tblcustomers c LEFT JOIN public.tblusers u ON u.id=c.user_id
    WHERE true
    ${filters.status === 'active' ? Prisma.sql`AND u.account_status='active'`
      : filters.status === 'disabled' ? Prisma.sql`AND u.account_status<>'active'` : Prisma.empty}
    ${filters.method === 'password' ? Prisma.sql`AND ${password}`
      : filters.method === 'google' ? Prisma.sql`AND ${google}` : Prisma.empty}
    ${filters.q ? Prisma.sql`AND (${fullName} ILIKE ${search} OR u.email ILIKE ${search} OR c.contact_number ILIKE ${search}
      ${phone ? Prisma.sql`OR regexp_replace(c.contact_number, '[^0-9]', '', 'g') LIKE ${'%' + phone + '%'}` : Prisma.empty})` : Prisma.empty}
  `
  const [result] = await db.$queryRaw<{ count: bigint }[]>`SELECT count(*) AS count ${scope}`
  const count = Number(result.count)
  const pages = Math.max(1, Math.ceil(count / pageSize))
  const page = Math.min(filters.page, pages)
  const rows = count ? await db.$queryRaw<CustomerRow[]>`
    SELECT selected.*, visits.reservations, visits."lastVisit"
    FROM (
      SELECT c.id::text, ${fullName} AS name, u.email, c.contact_number AS contact, coalesce(u.account_status, 'guest') AS status,
        ${password} AS password, ${google} AS google, c.last_name, c.first_name, c.id AS sort_id
      ${scope}
      ORDER BY c.last_name, c.first_name, c.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    ) selected
    CROSS JOIN LATERAL (
      SELECT count(*)::int AS reservations, max(coalesce(checked_out_at, booked_end_at))
        FILTER (WHERE reservation_status='checked_out') AS "lastVisit"
      FROM public.tblreservations r WHERE r.customer_id=selected.sort_id
    ) visits
    ORDER BY selected.last_name, selected.first_name, selected.sort_id
  ` : []
  return { rows, count, pages, page }
}

export async function loadAdminCustomer(id: bigint) {
  return customerDb().customer.findUnique({ where: { id }, select: {
    firstName: true, middleName: true, lastName: true, suffix: true, contactNumber: true, dateOfBirth: true, createdAt: true,
    originLocation: { select: { cityMunicipality: true, province: true } },
    user: { select: {
      email: true, emailVerified: true, accountStatus: true, createdAt: true,
      staffProfile: { select: { userId: true } }, staffRoles: { take: 1, select: { userId: true } },
      authAccounts: {
        where: { OR: [{ provider: { in: ['google', 'reserba-credentials'] } }, { provider: passwordProvider, passwordHash: { not: null } }] },
        select: { provider: true },
      },
    } },
    reservations: { take: 5, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: {
      ...financialFields, id: true, referenceCode: true, bookedStartAt: true, bookedEndAt: true, reservationStatus: true,
    } },
  } })
}

export type WalkInCustomerOption = { id: string; name: string; contact: string | null; origin: string }

export async function searchWalkInCustomers(input: unknown): Promise<WalkInCustomerOption[]> {
  const text = typeof input === 'string' ? input.replaceAll('\0', '').trim().slice(0, 100) : ''
  if (text.length < 2) return []
  const search = '%' + text.replace(/[\\%_]/g, '\\$&').replace(/\s+/g, '%') + '%'
  const phone = /^[+\d().\s-]+$/.test(text) ? text.replace(/\D/g, '') : ''
  return customerDb().$queryRaw<WalkInCustomerOption[]>`
    SELECT c.id::text, ${fullName} AS name, c.contact_number AS contact,
      concat_ws(', ', l.city_municipality, l.province) AS origin
    FROM public.tblcustomers c
    JOIN public.tbllocations l ON l.id = c.origin_location_id
    LEFT JOIN public.tblusers u ON u.id = c.user_id
    WHERE ${fullName} ILIKE ${search} OR u.email ILIKE ${search}
      ${phone ? Prisma.sql`OR regexp_replace(c.contact_number, '[^0-9]', '', 'g') LIKE ${'%' + phone + '%'}` : Prisma.empty}
    ORDER BY c.last_name, c.first_name, c.id LIMIT 12
  `
}

export class CustomerStatusError extends Error {}

export async function setAdminCustomerStatus(actor: bigint, customer: bigint, active: boolean, reason: string) {
  const next = active ? 'active' : 'inactive'
  const previous = active ? 'inactive' : 'active'
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_admin(${actor})) AS authorized`
    const [changed] = await tx.$queryRaw<{ id: bigint }[]>`
      UPDATE public.tblusers u SET account_status=${next}, updated_at=now()
      FROM public.tblcustomers c
      WHERE c.id=${customer} AND c.user_id=u.id AND u.id<>${actor} AND u.account_status=${previous}
        AND ${Prisma.raw(customerOnly)}
      RETURNING u.id
    `
    if (!changed) throw new CustomerStatusError('The account is unavailable for this change. Refresh the details and try again.')
    if (!active) {
      await tx.userSession.deleteMany({ where: {
        userId: changed.id, OR: [{ sessionToken: { startsWith: customerPrefix } }, { sessionToken: { startsWith: oauthPrefix } }],
      } })
    }
    await tx.auditLog.createMany({ data: {
      userId: actor, action: active ? 'customer_account_enabled' : 'customer_account_disabled',
      entityName: 'tblusers', recordId: String(changed.id),
      details: { customer_id: String(customer), previous_status: previous, account_status: next, ...(reason && { reason }) },
    } })
  })
}
