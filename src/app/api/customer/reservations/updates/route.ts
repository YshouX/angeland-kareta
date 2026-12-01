import { customerDb } from '@/lib/customer/db'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { customerTransactionLabel, paymentHref } from '@/lib/customer/payment-options'
import { paymentOwner } from '@/lib/customer/payments'
import { reservationsPath } from '@/lib/customer/reservation-options'

export async function GET() {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return Response.json({ error: 'Sign in to see your updates.' }, { status: 401 })
  const customerId = BigInt(identity.customerId)
  const db = customerDb()
  const [bookings, payments] = await Promise.all([
    db.reservationStatusHistory.findMany({
      where: { reservation: { customerId }, newStatus: { in: ['confirmed', 'rejected'] } },
      orderBy: [{ changedAt: 'desc' }, { id: 'desc' }], take: 6,
      select: { id: true, reservationId: true, changedAt: true, newStatus: true, changeReason: true,
        reservation: { select: { referenceCode: true } } },
    }),
    db.payment.findMany({
      where: { ...paymentOwner(customerId), paymentStatus: { in: ['verified', 'rejected'] }, verifiedAt: { not: null },
        verificationSource: { in: ['manual_ewallet', 'manual_cash'] } },
      orderBy: [{ verifiedAt: 'desc' }, { id: 'desc' }], take: 6,
      select: { id: true, paymentStatus: true, verifiedAt: true, rejectionReason: true,
        paymentMethod: true, verificationSource: true, proof: { select: { paymentId: true } },
        reservation: { select: { referenceCode: true } }, reservationExtension: { select: { reservation: { select: { referenceCode: true } } } } },
    }),
  ])
  const updates = [
    ...bookings.map(row => ({ id: 'booking-' + row.id, label: row.newStatus === 'confirmed' ? 'Reservation confirmed' : 'Reservation rejected',
      reference: row.reservation.referenceCode, reason: row.newStatus === 'rejected' ? row.changeReason : null,
      date: row.changedAt, href: reservationsPath + '/' + row.reservationId })),
    ...payments.map(row => ({ id: 'payment-' + row.id, label: customerTransactionLabel(row, !!row.proof),
      reference: row.reservation?.referenceCode ?? row.reservationExtension?.reservation.referenceCode,
      reason: row.rejectionReason, date: row.verifiedAt!, href: paymentHref(undefined, { payment: String(row.id) }) })),
  ].sort((left, right) => +right.date - +left.date).slice(0, 6)
  return Response.json({ updates }, { headers: { 'Cache-Control': 'private, no-store' } })
}
