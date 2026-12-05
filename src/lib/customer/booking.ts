import { createHash, randomUUID } from 'node:crypto'
import type { Prisma } from '@/generated/prisma/client'
import { manilaDate, validDate } from '@/lib/admin/report-filters'
import { bookingPaymentAmount, minimumBookingPayment, onlineBookingPolicy, type BookingCharges, type BookingQuote, type BookingSelection } from './booking-options'
import { customerDb } from './db'
import { facilityId, visitType, visitWindow } from './facility-options'
import { loadRates, occupiedFacilities } from './facilities'
import { lockFacilityConditions, restrictingCondition } from './facility-availability'
import { normalizeRate } from './reservation-options'
import { insertWalletTransfer, readWalletTransfer } from './payment-mutations'
import { decimalAmount, manualCashSource } from './payment-options'

export class BookingInputError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 429 = 400) {
    super(message)
  }
}

const pendingBookingLimit = 3
const hourlyBookingLimit = 5

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const bookingReference = () => 'RES-' + randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()
export const bookingDepositCents = () => BigInt(minimumBookingPayment)

export async function bookingSettings(db: Pick<Prisma.TransactionClient, 'resortSettings'> = customerDb()) {
  const settings = await db.resortSettings.findUnique({
    where: { id: 1 }, select: { bookingPolicyText: true, publicName: true, publicAddress: true, contactPhone: true },
  })
  return { settings, policy: [onlineBookingPolicy, settings?.bookingPolicyText?.trim()].filter(Boolean).join('\n\n') }
}

export const fitsParty = (pax: number, facilities: { minimum: number; maximum: number }[]) =>
  facilities.length > 0 && pax >= facilities.reduce((sum, row) => sum + row.minimum, 0) &&
  pax <= facilities.reduce((sum, row) => sum + row.maximum, 0)

export function bookingWindowOpen(window: { start: Date; end: Date }, channel: 'online' | 'walk_in', now = new Date()) {
  return channel === 'online' ? window.start > now : window.end > now && manilaDate(window.start) >= manilaDate(now)
}

export function bookingRateDate(start: Date, channel: 'online' | 'walk_in', now = new Date()) {
  return channel === 'walk_in' && start < now ? now : start
}

export async function buildBookingQuote(db: Prisma.TransactionClient, input: Partial<BookingSelection>, channel: 'online' | 'walk_in' = 'online') {
  const id = facilityId(input.facility)
  const type = visitType(input.type)
  const window = type && visitWindow(type, input.date, input.checkout)
  if (!id || !type || !window) throw new BookingInputError('Choose a valid facility, visit type, and arrival date.')
  const now = new Date()
  if (!bookingWindowOpen(window, channel, now)) throw new BookingInputError(channel === 'online'
    ? 'Check-in has already passed for that date. Choose a later date.'
    : 'That visit period has ended or its arrival date has passed. Choose another date.')
  const [facility, rates, occupied, restriction, { policy }] = await Promise.all([
    db.facility.findFirst({ where: { id, operationalStatus: 'active', capacity: { gt: 0 } }, select: { name: true, minimumCapacity: true, capacity: true } }),
    loadRates(db, [id], bookingRateDate(window.start, channel, now)),
    occupiedFacilities(db, [id], window),
    restrictingCondition(db, [id], window),
    bookingSettings(db),
  ])
  if (restriction) throw new BookingInputError(restriction)
  const rate = rates.get(String(id))?.find(row => row.current && normalizeRate(row.rateUnit) === type)
  if (!facility || occupied.has(id) || !rate || rate.currency.trim() !== 'PHP') {
    throw new BookingInputError(channel === 'online'
      ? 'This facility is unavailable for the selected visit. Choose another date or return to Facilities.'
      : 'This facility is unavailable for the selected visit. Choose another facility or date.')
  }
  const unit = Number(rate.amount.replace('.', ''))
  const total = unit * Math.max(1, window.nights)
  if (!Number.isSafeInteger(total) || total <= 0 || total > 999_999_999_999) throw new BookingInputError('A valid rental rate is unavailable for this visit.')
  const depositCents = Math.min(minimumBookingPayment, total)
  const charges: BookingCharges = { entrance: [], addons: [], depositCents, facilityOnly: true, nights: window.nights }
  const token = digest({ facility: String(id), name: facility.name, window, type, total, charges, policy })
  const quote: BookingQuote = { rate: unit, total, depositCents, token, policy }
  return { quote, window, type, id, charges, policy, facility }
}

function readSelection(data: FormData): Partial<BookingSelection> {
  try {
    const value = JSON.parse(String(data.get('selection')))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {
    // Invalid JSON uses the same message as an incomplete form.
  }
  throw new BookingInputError('Review your reservation details and try again.')
}

export async function submitBooking(identity: { customerId: string; userId: string }, data: FormData) {
  const key = data.get('key')
  if (typeof key !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(key)) {
    throw new BookingInputError('Reopen the booking form before submitting.')
  }
  const method = data.get('method')
  if (method !== 'cash' && method !== 'wallet') throw new BookingInputError('Select a payment method.')
  if (data.get('policy') !== 'accepted') throw new BookingInputError('Accept the reservation policies before submitting.')
  const customerId = BigInt(identity.customerId)
  const userId = BigInt(identity.userId)
  const db = customerDb()
  const where = { customerId_submissionKey: { customerId, submissionKey: key } }
  const prior = await db.reservation.findUnique({ where, select: { id: true } })
  if (prior) return prior.id
  const input = readSelection(data)
  const transfer = method === 'wallet' ? await readWalletTransfer(data) : null

  return db.$transaction(async tx => {
    await lockFacilityConditions(tx)
    const [customer] = await tx.$queryRaw<{ origin: bigint }[]>`
      SELECT origin_location_id AS origin FROM public.tblcustomers WHERE id = ${customerId} AND user_id = ${userId} FOR UPDATE
    `
    if (!customer) throw new BookingInputError('Complete your customer profile before booking.')
    const existing = await tx.reservation.findUnique({ where, select: { id: true } })
    if (existing) return existing.id
    const id = facilityId(input.facility)
    if (!id) throw new BookingInputError('Select a facility before submitting.')
    await tx.$queryRaw`SELECT id FROM public.tblfacilities WHERE id = ${id} FOR SHARE`
    const { quote, window, type, charges, policy } = await buildBookingQuote(tx, input)
    if (quote.token !== data.get('quote')) throw new BookingInputError('Rates or policies changed. Go back to Visit Details and check availability again.')
    const amount = bookingPaymentAmount(quote, data.get('paymentOption'), data.get('amount'))
    if (amount === null || (transfer && transfer.amount !== amount)) {
      throw new BookingInputError('Choose full payment or enter an amount between the minimum payment and the reservation total.')
    }
    const matching = await tx.reservation.findFirst({
      where: { customerId, reservationStatus: 'pending', bookedStartAt: window.start, bookedEndAt: window.end,
        items: { some: { facilityId: id, rateUnit: { not: 'add_on' } } } },
      select: { id: true },
    })
    if (matching) throw new BookingInputError('You already have a pending reservation for this facility and visit. Open My Reservations to review it.')
    // The existing customer row lock serializes successful submissions across app instances.
    // Count committed bookings so a retry, validation error, or rolled-back payment spends no quota.
    const [usage] = await tx.$queryRaw<{ pending: number; recent: number }[]>`
      SELECT count(*) FILTER (WHERE reservation_status = 'pending')::int AS pending,
             count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS recent
      FROM public.tblreservations
      WHERE customer_id = ${customerId} AND booking_channel = 'online' AND submission_key IS NOT NULL
        AND (reservation_status = 'pending' OR created_at > now() - interval '1 hour')
    `
    if (usage.pending >= pendingBookingLimit) {
      throw new BookingInputError('You already have ' + pendingBookingLimit + ' reservations awaiting review. Wait until one is reviewed or cancelled before booking again.', 409)
    }
    if (usage.recent >= hourlyBookingLimit) {
      throw new BookingInputError('You can submit up to ' + hourlyBookingLimit + ' reservations per hour. Try again later.', 429)
    }
    const reservation = await tx.reservation.create({
      data: { referenceCode: bookingReference(), customerId, originLocationId: customer.origin,
        bookedStartAt: window.start, bookedEndAt: window.end, bookingChannel: 'online',
        submissionKey: key, bookingCharges: charges,
        items: { create: { facilityId: id, unitRateAtBooking: decimalAmount(BigInt(quote.rate)), rateUnit: type } },
      },
      select: { id: true },
    })
    const owner = { reservationId: reservation.id, extensionId: null, paymentType: amount === BigInt(quote.total) ? 'reservation_full_payment' : 'reservation_down_payment' }
    const payment = transfer ? await insertWalletTransfer(tx, transfer, owner) : await tx.payment.create({
      data: { ...owner, amount: decimalAmount(amount), paymentMethod: 'cash', verificationSource: manualCashSource },
      select: { id: true },
    })
    await tx.auditLog.createMany({ data: [
      { userId, action: 'reservation_submitted', entityName: 'tblreservations', recordId: String(reservation.id),
        details: { policyAccepted: true, policyDigest: digest(policy) } },
      { userId, action: transfer ? 'payment_proof_submitted' : 'cash_payment_requested', entityName: 'tblpayments',
        recordId: String(payment.id), details: { reservation_id: String(reservation.id) } },
    ] })
    return reservation.id
  }, { isolationLevel: 'ReadCommitted' })
}

export function initialBookingDate(value: unknown) {
  return validDate(value) && value >= manilaDate() ? value : ''
}
