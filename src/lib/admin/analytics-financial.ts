import { Prisma } from '@/generated/prisma/client'
import { payableStates } from '@/lib/customer/payments'
import { reservationMoney } from '@/lib/customer/reservation-payment'
import { analyticsWhere, bookingChannel, bucket, localMidnight, manilaDay, recordedVisit, type AnalyticsScope } from './analytics-sql'

export type BookingGroup = { period: string; status: string; visit: string; channel: string; count: number }

export async function analyticsBookings(tx: Prisma.TransactionClient, scope: AnalyticsScope) {
  const { period } = scope
  const result = await tx.$queryRaw<(BookingGroup & { previous: boolean })[]>`
    WITH records AS (
      SELECT ${manilaDay(Prisma.sql`r.created_at`)} AS day, r.reservation_status AS status,
        ${recordedVisit} AS visit, ${bookingChannel} AS channel
      FROM public.tblreservations r
      WHERE r.created_at >= ${localMidnight(period.previous)} AND r.created_at < ${localMidnight(period.until)}
        ${analyticsWhere(scope)}
    )
    SELECT day < ${period.start}::date AS previous,
      CASE WHEN day >= ${period.start}::date THEN ${bucket(Prisma.sql`day`, period)} ELSE '' END AS period,
      status, visit, channel, count(*)::int AS count
    FROM records GROUP BY 1, 2, 3, 4, 5
  `
  return {
    rows: result.filter(row => !row.previous),
    previous: result.reduce((count, row) => count + (row.previous ? row.count : 0), 0),
  }
}

export type CollectedGroup = { period: string; currency: string; amount: string; count: number; previous: boolean }

export function analyticsCollected(tx: Prisma.TransactionClient, scope: AnalyticsScope) {
  const { period } = scope
  return tx.$queryRaw<CollectedGroup[]>`
    WITH payments AS (
      SELECT ${manilaDay(Prisma.sql`p.payment_date`)} AS day, btrim(p.currency) AS currency, p.amount
      FROM public.tblpayments p
      LEFT JOIN public.tblreservation_extensions extension ON extension.id = p.extension_id
      JOIN public.tblreservations r ON r.id = coalesce(p.reservation_id, extension.reservation_id)
      WHERE p.payment_status = 'verified'
        AND p.payment_date >= ${localMidnight(period.previous)} AND p.payment_date < ${localMidnight(period.until)}
        ${analyticsWhere(scope)}
        AND NOT (
          (lower(btrim(p.payment_method)) = 'paymongo' OR lower(btrim(coalesce(p.verification_source, ''))) = 'paymongo')
          AND nullif(btrim(p.reference_number), '') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.tblpayments earlier
            WHERE earlier.id < p.id AND earlier.payment_status = 'verified' AND earlier.payment_date IS NOT NULL
              AND earlier.currency = p.currency AND btrim(earlier.reference_number) = btrim(p.reference_number)
              AND (lower(btrim(earlier.payment_method)) = 'paymongo' OR lower(btrim(coalesce(earlier.verification_source, ''))) = 'paymongo')
          )
        )
    )
    SELECT day < ${period.start}::date AS previous,
      CASE WHEN day >= ${period.start}::date THEN ${bucket(Prisma.sql`day`, period)} ELSE '' END AS period,
      currency, sum(amount)::text AS amount, count(*)::int AS count
    FROM payments GROUP BY 1, 2, 3
    ORDER BY (currency = 'PHP') DESC, currency, period
  `
}

const ledgerPayment = { amount: true, currency: true, paymentStatus: true, paymentMethod: true,
  verificationSource: true, referenceNumber: true } satisfies Prisma.PaymentSelect
const verifiedOnly = { where: { paymentStatus: 'verified' }, select: ledgerPayment }

export async function analyticsOutstanding(tx: Prisma.TransactionClient, scope: AnalyticsScope) {
  const { period } = scope
  // Fetch only the eligible booking IDs and process the same payable ledger as
  // the Payments workspace in batches with no customer contact fields.
  const matches = await tx.$queryRaw<{ id: bigint }[]>`
    SELECT r.id FROM public.tblreservations r
    WHERE r.booked_start_at >= ${localMidnight(period.start)} AND r.booked_start_at < ${localMidnight(period.until)}
      AND r.reservation_status IN (${Prisma.join(payableStates)}) ${analyticsWhere(scope)}
    ORDER BY r.id
  `
  let total = BigInt(0)
  let outstanding = 0
  let unavailable = 0
  for (let start = 0; start < matches.length; start += 100) {
    const records = await tx.reservation.findMany({
      where: { id: { in: matches.slice(start, start + 100).map(row => row.id) } },
      select: {
        bookedStartAt: true, bookedEndAt: true, bookingCharges: true,
        items: { select: { rateUnit: true, unitRateAtBooking: true, currency: true } },
        payments: verifiedOnly,
        extensions: { where: { extensionStatus: 'approved' }, select: {
          extensionAmount: true, previousEndAt: true, currency: true, payments: verifiedOnly,
        } },
      },
    })
    for (const reservation of records) {
      const { balance } = reservationMoney(reservation)
      if (balance === null) unavailable++
      else if (balance > BigInt(0)) {
        outstanding++
        total += balance
      }
    }
  }
  return { amount: total.toString(), count: outstanding, unavailable }
}
