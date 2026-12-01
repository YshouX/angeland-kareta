import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { financialFields, paymentFields } from '@/lib/customer/reservations'
import { payableStates, paymentDateSql, paymentMethodSql, paymentPlan, paymentProviderSql } from '@/lib/customer/payments'
import { eWalletAliases } from '@/lib/customer/payment-options'
import { reservationMoney } from '@/lib/customer/reservation-payment'
import { dateOffset } from './report-filters'
import type { AdminPaymentFilters } from './payment-filters'

const pageSize = 15
const pendingReview = Prisma.sql`p.payment_status = 'pending' AND NOT ${paymentProviderSql}`
const customerName = Prisma.sql`concat_ws(' ', c.first_name, c.last_name)`
const reservationLink = Prisma.sql`
  LEFT JOIN public.tblreservation_extensions ex ON ex.id = p.extension_id
  JOIN public.tblreservations r ON r.id = coalesce(p.reservation_id, ex.reservation_id)
  JOIN public.tblcustomers c ON c.id = r.customer_id
`
const literalSearch = (value: string) => value.replace(/[\\%_]/g, '\\$&')
const pagination = (count: number, requested: number) => {
  const pages = Math.max(1, Math.ceil(count / pageSize))
  return { count, pages, page: Math.min(requested, pages) }
}

export type AdminTransaction = {
  id: string; referenceNumber: string | null; reservationReference: string; customerName: string;
  paymentDate: Date; paymentMethod: string; paymentType: string; verificationSource: string | null;
  paymentStatus: string; amount: string; currency: string
}

export async function countPendingPaymentReviews() {
  const [row] = await customerDb().$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM public.tblpayments p WHERE ${pendingReview}
  `
  return Number(row.count)
}

export async function loadAdminTransactions(filters: AdminPaymentFilters) {
  const db = customerDb()
  const search = '%' + literalSearch(filters.q) + '%'
  const scope = Prisma.sql`
    FROM public.tblpayments p ${reservationLink}
    WHERE true
    ${filters.status === 'pending' ? Prisma.sql`AND ${pendingReview}`
      : filters.status ? Prisma.sql`AND p.payment_status = ${filters.status}` : Prisma.empty}
    ${filters.method === 'cash' ? Prisma.sql`AND ${paymentMethodSql} = 'cash' AND NOT ${paymentProviderSql}`
      : filters.method === 'wallet' ? Prisma.sql`AND ${paymentMethodSql} IN (${Prisma.join(eWalletAliases)}) AND NOT ${paymentProviderSql}` : Prisma.empty}
    ${filters.from ? Prisma.sql`AND ${paymentDateSql} >= ${filters.from + 'T00:00:00+08:00'}::timestamptz` : Prisma.empty}
    ${filters.to && filters.to !== '9999-12-31' ? Prisma.sql`AND ${paymentDateSql} < ${dateOffset(filters.to, 1) + 'T00:00:00+08:00'}::timestamptz` : Prisma.empty}
    ${filters.q ? Prisma.sql`AND (p.reference_number ILIKE ${search} OR ('PAY-' || p.id::text) ILIKE ${search}
      OR r.reference_code ILIKE ${search} OR ${customerName} ILIKE ${search})` : Prisma.empty}
  `
  const [result] = await db.$queryRaw<{ count: bigint }[]>`SELECT count(*) AS count ${scope}`
  const meta = pagination(Number(result.count), filters.page)
  const rows = meta.count ? await db.$queryRaw<AdminTransaction[]>`
    SELECT p.id::text, p.reference_number AS "referenceNumber", r.reference_code AS "reservationReference",
      ${customerName} AS "customerName", ${paymentDateSql} AS "paymentDate", p.payment_method AS "paymentMethod",
      p.payment_type AS "paymentType", p.payment_status AS "paymentStatus", p.verification_source AS "verificationSource",
      p.amount::text, p.currency
    ${scope} ORDER BY ${paymentDateSql} DESC, p.id DESC LIMIT ${pageSize} OFFSET ${(meta.page - 1) * pageSize}
  ` : []
  return { ...meta, rows }
}

const balanceFields = {
  ...financialFields, id: true, customerId: true, referenceCode: true, reservationStatus: true, bookedStartAt: true, bookedEndAt: true,
  customer: { select: { firstName: true, lastName: true } },
} satisfies Prisma.ReservationSelect

export async function loadAdminBalances(filters: AdminPaymentFilters) {
  const tokens = filters.q.split(/\s+/).filter(Boolean)
  const search = { contains: literalSearch(filters.q), mode: 'insensitive' as const }
  const bookings = await customerDb().reservation.findMany({
    where: { reservationStatus: { in: payableStates },
      ...(tokens.length && { OR: [
        { referenceCode: search }, { items: { some: { facility: { name: search } } } },
        { AND: tokens.map(token => ({
          OR: ['firstName', 'lastName'].map(field => ({
            customer: { [field]: { contains: literalSearch(token), mode: 'insensitive' as const } },
          })),
        })) },
      ] }),
    },
    select: balanceFields, orderBy: [{ bookedStartAt: 'asc' }, { id: 'asc' }],
  })
  const priced = bookings.map(booking => ({ booking, money: reservationMoney(booking) }))
  const rows = priced.filter(({ money }) => money.balance !== null && money.balance > 0)
  const unpriced = priced.filter(({ money }) => money.balance === null).length
  const meta = pagination(rows.length, filters.page)
  return { ...meta, unpriced, rows: rows.slice((meta.page - 1) * pageSize, meta.page * pageSize) }
}

export async function loadAdminPaymentDetail(id: bigint) {
  const reservation = { select: balanceFields }
  const payment = await customerDb().payment.findUnique({ where: { id }, select: {
    ...paymentFields, rejectionReason: true, verifiedAt: true, verifier: { select: { displayName: true } },
    proof: { select: { paymentId: true } }, reservation,
    reservationExtension: { select: { reservation } },
  } })
  const booking = payment?.reservation ?? payment?.reservationExtension?.reservation
  return payment && booking ? { payment, booking, money: reservationMoney(booking) } : null
}

export async function loadAdminBalanceDetail(id: bigint) {
  const booking = await customerDb().reservation.findUnique({ where: { id }, select: balanceFields })
  if (!booking) return null
  const money = reservationMoney(booking)
  const pending = [...booking.payments, ...booking.extensions.flatMap(extension => extension.payments)]
    .find(payment => payment.paymentStatus === 'pending')
  return { booking, money, pending, plan: pending ? null : paymentPlan(booking) }
}
