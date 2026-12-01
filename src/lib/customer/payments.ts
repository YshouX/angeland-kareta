import { Prisma } from '@/generated/prisma/client'
import { dateOffset } from '@/lib/admin/report-filters'
import { customerDb } from './db'
import { financialFields, paymentFields } from './reservations'
import { recordedBookingCharges } from './booking-options'
import { reservationMoney } from './reservation-payment'
import { payMongo, verifiedPayments } from './balance'
import { amountInCents, eWalletAliases, manualCashSource, type PaymentFilters } from './payment-options'

export const payableStates = ['pending', 'confirmed', 'checked_in', 'checked_out']
export const manualSource = 'manual_ewallet'
const zero = BigInt(0)
const pageSize = 12
const bookingFields = {
  id: true, referenceCode: true, customerId: true, reservationStatus: true, bookedStartAt: true, bookedEndAt: true,
  ...financialFields,
} satisfies Prisma.ReservationSelect
export type PaymentBooking = Prisma.ReservationGetPayload<{ select: typeof bookingFields }>
type DB = Pick<Prisma.TransactionClient, 'reservation' | 'payment' | '$queryRaw'>

export const paymentOwner = (customerId: bigint): Prisma.PaymentWhereInput => ({
  OR: [{ reservation: { customerId } }, { reservationExtension: { reservation: { customerId } } }],
})

export async function paymentBooking(customerId: bigint, id: bigint, db: DB = customerDb()) {
  return db.reservation.findFirst({ where: { id, customerId }, select: bookingFields })
}

export const linkedPayments = (id: bigint): Prisma.PaymentWhereInput => ({
  OR: [{ reservationId: id }, { reservationExtension: { reservationId: id } }],
})

export async function lockPaymentBooking(db: DB, id: bigint, customerId?: bigint) {
  const [row] = await db.$queryRaw<{ id: bigint; customerId: bigint }[]>`
    SELECT id, customer_id AS "customerId" FROM public.tblreservations WHERE id = ${id}
    ${customerId === undefined ? Prisma.empty : Prisma.sql`AND customer_id = ${customerId}`} FOR UPDATE
  `
  return row
}

type AmountRecord = Prisma.PaymentGetPayload<{ select: typeof paymentFields }>
const paidBy = (payments: AmountRecord[]) => verifiedPayments(payments.map(payment => ({
  amount: payment.amount.toFixed(2), currency: payment.currency, status: payment.paymentStatus,
  method: payment.paymentMethod, source: payment.verificationSource, reference: payment.referenceNumber,
})))

export function paymentPlan(booking: PaymentBooking) {
  if (!payableStates.includes(booking.reservationStatus)) return null
  const { balance, total, extensionTotal, downPayment } = reservationMoney(booking)
  if (!balance || total === null || extensionTotal === null) return null
  const directPaid = paidBy(booking.payments)
  if (directPaid === null) return null
  const directLeft = total - extensionTotal - directPaid
  const min = (first: bigint, second: bigint) => first < second ? first : second
  if (directLeft > 0) {
    if (booking.reservationStatus === 'pending' && downPayment !== null) {
      return directPaid < downPayment
        ? { amount: min(downPayment - directPaid, balance),
          maximum: recordedBookingCharges(booking.bookingCharges)?.facilityOnly ? min(directLeft, balance) : undefined, type: 'reservation_down_payment', reservationId: booking.id, extensionId: null }
        : null
    }
    return { amount: min(directLeft, balance),
      type: directPaid === zero && directLeft <= balance ? 'reservation_full_payment' : 'reservation_balance_payment',
      reservationId: booking.id, extensionId: null }
  }
  for (const extension of booking.extensions) {
    const paid = paidBy(extension.payments)
    if (paid === null) return null
    const remaining = (amountInCents(extension.extensionAmount.toFixed(2)) ?? zero) - paid
    if (remaining > 0) return { amount: min(remaining, balance), type: 'extension', reservationId: null, extensionId: extension.id }
  }
  return null
}

export async function loadCustomerFunds(customerId: bigint) {
  const db = customerDb()
  const [bookings, payments] = await Promise.all([
    db.reservation.findMany({ where: { customerId, reservationStatus: { in: payableStates } }, select: bookingFields,
      orderBy: [{ bookedStartAt: 'asc' }, { id: 'asc' }] }),
    db.payment.findMany({ where: { AND: [paymentOwner(customerId),
      { OR: [{ paymentStatus: 'pending' }, { paymentStatus: 'verified', currency: 'PHP' }] }] }, select: {
      ...paymentFields, reservationId: true, reservationExtension: { select: { reservationId: true } },
    }, orderBy: { id: 'asc' } }),
  ])
  const pendingByBooking = new Map<bigint, { cashAmount: bigint | null; review: bigint; manual: boolean; cash: boolean; firstId: bigint }>()
  for (const payment of payments) {
    if (payment.paymentStatus !== 'pending') continue
    const id = payment.reservationId ?? payment.reservationExtension?.reservationId
    if (!id) continue
    const amount = payment.currency.trim() === 'PHP' ? amountInCents(payment.amount.toFixed(2)) : null
    const previous = pendingByBooking.get(id)
    const provider = payMongo(payment.paymentMethod, payment.verificationSource)
    const cash = payment.verificationSource === manualCashSource
    const cashAmount = previous?.cashAmount === undefined ? zero : previous.cashAmount
    const preferCurrent = !previous || (cash && !previous.cash) || (!provider && !previous.manual)
    pendingByBooking.set(id, {
      cashAmount: !cash ? cashAmount : amount === null || cashAmount === null ? null : cashAmount + amount,
      review: (previous?.review ?? zero) + (provider || cash ? zero : amount ?? zero),
      firstId: preferCurrent ? payment.id : previous.firstId, manual: !!previous?.manual || !provider, cash: !!previous?.cash || cash,
    })
  }
  const balances = bookings.map(booking => ({
    ...booking, money: reservationMoney(booking), pending: pendingByBooking.get(booking.id),
  })).filter(row => row.money.balance === null || row.money.balance > 0)
  return {
    balances, outstanding: balances.reduce((sum, row) => sum + (row.money.balance ?? zero), zero),
    unpriced: balances.filter(row => row.money.balance === null).length, paid: paidBy(payments),
    awaiting: [...pendingByBooking.values()].reduce((sum, pending) => sum + pending.review, zero),
  }
}

type TransactionRow = {
  id: string; referenceNumber: string | null; reservationId: string; reservationReference: string;
  paymentDate: Date; paymentType: string; paymentMethod: string; verificationSource: string | null;
  amount: string; currency: string; paymentStatus: string; hasProof: boolean; usesSubmissionDate: boolean
}

export const paymentProviderSql = Prisma.sql`(lower(btrim(p.payment_method)) = 'paymongo' OR coalesce(lower(btrim(p.verification_source)) = 'paymongo', false))`
export const paymentMethodSql = Prisma.sql`regexp_replace(lower(btrim(p.payment_method)), '[[:space:]-]+', '_', 'g')`
export const paymentDateSql = Prisma.sql`coalesce(p.payment_date, p.created_at)`

export async function loadTransactions(customerId: bigint, filters: PaymentFilters) {
  const db = customerDb()
  const references = filters.q.replace(/[\\%_]/g, '\\$&')
  const search = '%' + references + '%'
  const provider = paymentProviderSql
  const normalizedMethod = paymentMethodSql
  const methods = {
    paymongo: provider, wallet: Prisma.sql`NOT ${provider} AND ${normalizedMethod} IN (${Prisma.join(eWalletAliases)})`,
    cash: Prisma.sql`NOT ${provider} AND ${normalizedMethod} = 'cash'`,
  }
  const statuses = {
    review: Prisma.sql`p.payment_status = 'pending' AND NOT ${provider}`,
    processing: Prisma.sql`p.payment_status = 'pending' AND ${provider}`,
    verified: Prisma.sql`p.payment_status = 'verified' AND NOT ${provider}`,
    paid: Prisma.sql`p.payment_status = 'verified' AND ${provider}`,
    rejected: Prisma.sql`p.payment_status = 'rejected' AND NOT ${provider}`,
    failed: Prisma.sql`p.payment_status = 'rejected' AND ${provider}`,
    cancelled: Prisma.sql`p.payment_status = 'voided'`, refunded: Prisma.sql`p.payment_status = 'refunded'`,
  }
  const date = paymentDateSql
  const from = Prisma.sql`
    FROM public.tblreservations r
    JOIN LATERAL (
      SELECT p1.* FROM public.tblpayments p1 WHERE p1.reservation_id = r.id
      UNION ALL
      SELECT p2.* FROM public.tblpayments p2 JOIN public.tblreservation_extensions ex ON ex.id = p2.extension_id
      WHERE ex.reservation_id = r.id
    ) p ON true
    WHERE r.customer_id = ${customerId}
    ${filters.reservation ? Prisma.sql`AND r.id = ${BigInt(filters.reservation)}` : Prisma.empty}
    ${filters.method ? Prisma.sql`AND ${methods[filters.method]}` : Prisma.empty}
    ${filters.status ? Prisma.sql`AND ${statuses[filters.status]}` : Prisma.empty}
    ${filters.from ? Prisma.sql`AND ${date} >= ${filters.from + 'T00:00:00+08:00'}::timestamptz` : Prisma.empty}
    ${filters.to && filters.to !== '9999-12-31' ? Prisma.sql`AND ${date} < ${dateOffset(filters.to, 1) + 'T00:00:00+08:00'}::timestamptz` : Prisma.empty}
    ${references ? Prisma.sql`AND (p.reference_number ILIKE ${search} OR ('PAY-' || p.id::text) ILIKE ${search}
      OR r.reference_code ILIKE ${search} OR EXISTS (
        SELECT 1 FROM public.tblreservation_items i JOIN public.tblfacilities f ON f.id = i.facility_id
        WHERE i.reservation_id = r.id AND f.name ILIKE ${search}
      ))` : Prisma.empty}
  `
  const [{ count }] = await db.$queryRaw<{ count: bigint }[]>`SELECT count(*) AS count ${from}`
  const total = Number(count)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(filters.page, pages)
  const rows = total ? await db.$queryRaw<TransactionRow[]>`
    SELECT p.id::text, p.reference_number AS "referenceNumber", r.id::text AS "reservationId",
      r.reference_code AS "reservationReference", ${date} AS "paymentDate", p.payment_type AS "paymentType",
      p.payment_method AS "paymentMethod", p.verification_source AS "verificationSource", p.amount::text,
      p.currency, p.payment_status AS "paymentStatus", (p.payment_date IS NULL) AS "usesSubmissionDate",
      EXISTS (SELECT 1 FROM public.tblpayment_proofs proof WHERE proof.payment_id = p.id) AS "hasProof"
    ${from} ORDER BY ${date} DESC, p.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  ` : []
  return { rows, total, page, pages }
}

export async function loadPayment(customerId: bigint, paymentId: bigint) {
  const db = customerDb()
  const payment = await db.payment.findFirst({ where: { id: paymentId, ...paymentOwner(customerId) }, select: {
    ...paymentFields, reservationId: true, providerCheckoutId: true, rejectionReason: true, verifiedAt: true,
    reservationExtension: { select: { reservationId: true } }, proof: { select: { paymentId: true } },
  } })
  const id = payment?.reservationId ?? payment?.reservationExtension?.reservationId
  const booking = id ? await paymentBooking(customerId, id) : null
  return payment && booking ? { payment, booking, money: reservationMoney(booking) } : null
}
