import { payMongo, pesos, verifiedPayments } from './balance'
import { manilaDate } from '@/lib/admin/report-filters'
import { visitWindow } from './facility-options'
import { normalizeRate, recordedVisitType } from './reservation-options'
import { chargeTotal, recordedBookingCharges } from './booking-options'

type Money = { toFixed(places: number): string }
type Payment = { amount: Money; currency: string; paymentStatus: string; paymentMethod: string; verificationSource: string | null; referenceNumber: string | null }
type Item = { rateUnit: string; unitRateAtBooking: Money; currency: string }
type Extension = { extensionAmount: Money; previousEndAt: Date; currency: string; payments: Payment[] }
type Booking = { bookedStartAt: Date; bookedEndAt: Date; items: Item[]; extensions: Extension[]; payments: Payment[]; bookingCharges?: unknown }

const cents = (value: Money) => BigInt(value.toFixed(2).replace('.', ''))
const sum = (values: Money[]) => values.reduce((total, value) => total + cents(value), BigInt(0))
export const recordedMoney = (value: Money, currency: string) => currency.trim() === 'PHP'
  ? pesos(cents(value))
  : currency.trim() + ' ' + value.toFixed(2)

export function reservationMoney(booking: Booking) {
  const items = booking.items
  const originalEnd = booking.extensions.reduce((end, extension) => extension.previousEndAt < end ? extension.previousEndAt : end, booking.bookedEndAt)
  const type = recordedVisitType(items.map(item => item.rateUnit), booking.bookedStartAt, originalEnd)
  const charges = recordedBookingCharges(booking.bookingCharges)
  const schedule = type && visitWindow(type, manilaDate(booking.bookedStartAt), charges?.nights === undefined ? undefined : manilaDate(originalEnd))
  const rental = items.filter(item => normalizeRate(item.rateUnit) !== 'add_on')
  const extras = items.filter(item => normalizeRate(item.rateUnit) === 'add_on')
  const fixedRental = rental.length && schedule && +schedule.start === +booking.bookedStartAt &&
    +schedule.end === +originalEnd && (charges?.nights === undefined || schedule.nights === charges.nights) && rental.every(item => normalizeRate(item.rateUnit) === type && item.currency.trim() === 'PHP')
  const rentalTotal = fixedRental ? sum(rental.map(item => item.unitRateAtBooking)) * BigInt(Math.max(schedule.nights, 1)) : null
  const entranceTotal = charges && !charges.facilityOnly ? BigInt(chargeTotal(charges.entrance)) : null
  const addonTotal = charges ? BigInt(chargeTotal(charges.addons)) : BigInt(0)
  const extrasTotal = extras.every(item => item.currency.trim() === 'PHP') ? sum(extras.map(item => item.unitRateAtBooking)) + addonTotal : null
  const extensionTotal = booking.extensions.every(extension => extension.currency.trim() === 'PHP') ? sum(booking.extensions.map(extension => extension.extensionAmount)) : null
  const total = rentalTotal !== null && extrasTotal !== null && extensionTotal !== null
    ? rentalTotal + extrasTotal + extensionTotal + (entranceTotal ?? BigInt(0)) : null
  const payments = [...booking.payments, ...booking.extensions.flatMap(extension => extension.payments)]
  const paid = verifiedPayments(payments.map(payment => ({
    amount: payment.amount.toFixed(2), currency: payment.currency, status: payment.paymentStatus,
    method: payment.paymentMethod, source: payment.verificationSource, reference: payment.referenceNumber,
  })))
  const balance = total !== null && paid !== null ? (total > paid ? total - paid : BigInt(0)) : null
  const pendingVerification = payments.some(payment => payment.paymentStatus === 'pending' && !payMongo(payment.paymentMethod, payment.verificationSource))
  const processing = payments.some(payment => payment.paymentStatus === 'pending' && payMongo(payment.paymentMethod, payment.verificationSource))
  const status = balance === BigInt(0) ? 'Paid in Full' : pendingVerification ? 'Payment Pending Review' : processing ? 'Processing' :
    balance === null ? 'Balance Unavailable' : paid && paid > 0 ? 'Balance Due' : 'Unpaid'
  const downPayment = charges ? BigInt(charges.depositCents) : null
  return { total, rentalTotal, entranceTotal, extrasTotal, extensionTotal, downPayment, paid, balance, pending: pendingVerification || processing, pendingVerification, processing, status }
}
