import { Prisma } from '@/generated/prisma/client'
import type { BookingFilters } from '@/app/admin/reservations/booking-filters'
import { facilityId, visitType, visitWindow } from '@/lib/customer/facility-options'
import { facilityIds, manilaDate, type ReportFacility } from './report-filters'
import { bookingRateDate, bookingWindowOpen, fitsParty, BookingInputError } from '@/lib/customer/booking'
import { amountInCents, decimalAmount, manualCashSource } from '@/lib/customer/payment-options'
import { pendingPayment } from '@/lib/customer/payment-mutations'
import { recordedBookingCharges } from '@/lib/customer/booking-options'
import { verifiedPayments } from '@/lib/customer/balance'
import { customerDb } from '@/lib/customer/db'
import { lockFacilityConditions, restrictingCondition } from '@/lib/customer/facility-availability'
import { loadRates, occupiedFacilities } from '@/lib/customer/facilities'
import { linkedPayments, lockPaymentBooking, payableStates, paymentBooking, paymentPlan } from '@/lib/customer/payments'
import { reservationMoney } from '@/lib/customer/reservation-payment'
import { normalizeRate } from '@/lib/customer/reservation-options'
import { financialFields } from '@/lib/customer/reservations'

const bookingFields = {
  ...financialFields, id: true, referenceCode: true, reservationStatus: true, bookedStartAt: true, bookedEndAt: true,
  guestCount: true, bookingChannel: true, createdAt: true, submissionKey: true,
  customer: { select: { firstName: true, lastName: true, contactNumber: true, user: { select: { email: true } } } },
  touristCategory: { select: { categoryName: true } },
  originLocation: { select: { cityMunicipality: true, province: true } },
  statusHistory: { where: { newStatus: 'rejected' }, take: 1, orderBy: { id: 'desc' }, select: { changeReason: true } },
} satisfies Prisma.ReservationSelect
type ReviewBooking = Prisma.ReservationGetPayload<{ select: typeof bookingFields }>

const reviewable = { submissionKey: { not: null } } satisfies Prisma.ReservationWhereInput

async function conflictingFacilities(db: Prisma.TransactionClient, row: ReviewBooking, ids: bigint[]) {
  const occupied = await occupiedFacilities(db, ids, { start: row.bookedStartAt, end: row.bookedEndAt }, row.id)
  return [...new Set(row.items.filter(item => occupied.has(item.facility.id)).map(item => item.facility.name))]
}

async function confirmationRequirements(db: Prisma.TransactionClient, row: ReviewBooking, lock = false) {
  const charges = recordedBookingCharges(row.bookingCharges)
  const channel = row.bookingChannel === 'walk_in' ? 'walk_in' : 'online'
  const type = visitType(row.items[0]?.rateUnit)
  const window = type && visitWindow(type, manilaDate(row.bookedStartAt), charges?.nights === undefined ? undefined : manilaDate(row.bookedEndAt))
  const ids = [...new Set(row.items.map(item => item.facility.id))]
  const invalidParty = charges?.facilityOnly
    ? row.items.length !== 1 || charges.entrance.length > 0 || charges.addons.length > 0
    : row.guestCount === null || charges?.entrance.reduce((sum, line) => sum + line.quantity, 0) !== row.guestCount
  if (!charges || !window || ids.length !== row.items.length || !ids.length || +window.start !== +row.bookedStartAt ||
      (charges.nights !== undefined && charges.nights !== window.nights) || +window.end !== +row.bookedEndAt || row.items.some(item => item.rateUnit !== type) ||
      invalidParty || !bookingWindowOpen(window, channel)) {
    const conflicts = !lock && row.bookedStartAt < row.bookedEndAt ? await conflictingFacilities(db, row, ids) : []
    return { availability: 'This reservation needs valid visit details and an open visit period.', payment: 'Review the recorded charges.', conflicts }
  }

  // Read facility status and capacities under lock when deciding. The existing exclusion constraint remains the final backstop.
  const facilities = await db.$queryRaw<{ minimum: number; maximum: number | null; status: string }[]>`
    SELECT COALESCE(minimum_capacity, 1) AS minimum, capacity AS maximum, operational_status AS status
    FROM public.tblfacilities WHERE id IN (${Prisma.join(ids)}) ORDER BY id ${lock ? Prisma.sql`FOR NO KEY UPDATE` : Prisma.empty}
  `
  const capacity = facilities.flatMap(facility => facility.status === 'active' && facility.maximum
    ? [{ minimum: facility.minimum, maximum: facility.maximum }] : [])
  const conflicts = await conflictingFacilities(db, row, ids)
  const rates = await loadRates(db, ids, bookingRateDate(window.start, channel))
  const supported = ids.every(id => rates.get(String(id))?.some(rate => rate.current && normalizeRate(rate.rateUnit) === type && rate.currency.trim() === 'PHP' && Number(rate.amount) > 0))
  const restriction = await restrictingCondition(db, ids, window)
  const availability = restriction ?? (capacity.length !== ids.length || (row.guestCount !== null && !fitsParty(row.guestCount, capacity))
    ? 'A facility is inactive or the selected facilities no longer accommodate this party.'
    : !conflicts.length && !supported ? 'One or more facilities no longer support this visit type on the requested date.' : null)

  const money = reservationMoney(row)
  const paid = verifiedPayments(row.payments.map(record => ({
    amount: record.amount.toFixed(2), currency: record.currency, status: record.paymentStatus,
    method: record.paymentMethod, source: record.verificationSource, reference: record.referenceNumber,
  })))
  const payment = money.total === null || money.total < BigInt(charges.depositCents)
    ? 'Review the recorded charges.'
    : paid === null || paid < BigInt(charges.depositCents) ? 'The required down payment is awaiting verification.' : null
  return { availability, payment, conflicts }
}

export async function loadAdminBookings(filters: BookingFilters, facilities: ReportFacility[]) {
  const db = customerDb()
  const { status, q: reference, dashboard } = filters
  const customer = facilityId(filters.customer)
  let { page } = filters
  const lookup = customer === undefined
    ? { startsWith: reference.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }
    : { equals: reference }
  const scope: Prisma.ReservationWhereInput = {}
  if (dashboard) {
    const period = { gte: new Date(dashboard.start + 'T00:00:00+08:00'), lt: new Date(Date.parse(dashboard.end + 'T00:00:00+08:00') + 86_400_000) }
    if (dashboard.basis === 'booking') scope.createdAt = period
    else scope.bookedStartAt = period
    if (dashboard.status !== 'all') scope.reservationStatus = dashboard.status
    const ids = facilityIds(dashboard.facility, facilities)
    if (ids !== null) scope.items = { some: { facilityId: { in: ids.map(BigInt) } } }
  }
  const where: Prisma.ReservationWhereInput = { ...(status === 'pending' ? { ...reviewable, reservationStatus: 'pending' }
    : status === 'history' ? { reservationStatus: { not: 'pending' } } : {}),
    ...(customer !== undefined ? { customerId: customer } : {}),
    ...(reference ? { referenceCode: lookup } : {}),
    ...(filters.channel && { bookingChannel: { in: filters.channel === 'walk_in' ? ['walk_in', 'walk-in', 'walk in', 'walkin'] : ['online'], mode: 'insensitive' } }),
    ...(dashboard && { AND: scope }),
  }
  const take = 15
  const count = await db.reservation.count({ where })
  const pages = Math.max(1, Math.ceil(count / take))
  page = Math.min(page, pages)
  const rows = await db.reservation.findMany({
    where, orderBy: [{ createdAt: status === 'pending' ? 'asc' : 'desc' }, { id: 'asc' }],
    select: bookingFields, skip: (page - 1) * take, take,
  })
  const bookings = await Promise.all(rows.map(row => bookingDetails(db, row)))
  return { bookings, pages, page, count }
}

async function bookingDetails(db: Prisma.TransactionClient, row: ReviewBooking) {
  return { row, money: reservationMoney(row),
    readiness: row.reservationStatus === 'pending' && row.submissionKey ? await confirmationRequirements(db, row) : null }
}

export async function loadAdminBooking(id: bigint, customer?: bigint) {
  const db = customerDb()
  const row = await db.reservation.findFirst({ where: { id, customerId: customer }, select: bookingFields })
  return row ? bookingDetails(db, row) : null
}

export async function decideBooking(actor: bigint, booking: bigint, decision: 'confirm' | 'reject', reason: string) {
  reason = reason.trim()
  if (decision === 'reject' && (reason.length < 5 || reason.length > 500 || reason.includes('\0'))) {
    throw new BookingInputError('Enter a rejection reason of 5 to 500 characters.')
  }
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'reservations.decide')) AS authorized`
    if (decision === 'confirm') await lockFacilityConditions(tx)
    await lockPaymentBooking(tx, booking)
    const row = await tx.reservation.findFirst({ where: { id: booking, ...reviewable }, select: bookingFields })
    if (row?.reservationStatus !== 'pending') throw new BookingInputError('This reservation has already been resolved.')
    if (decision === 'confirm') {
      const { availability, payment, conflicts } = await confirmationRequirements(tx, row, true)
      const issue = payment ?? availability ?? (conflicts.length ? 'A confirmed stay overlaps this visit.' : null)
      if (issue) throw new BookingInputError(issue)
    }
    await applyBookingDecision(tx, actor, booking, decision, reason)
  })
}

// Internal transaction step. Callers validate the decision and hold the facility lock.
export async function applyBookingDecision(tx: Prisma.TransactionClient, actor: bigint, booking: bigint, decision: 'confirm' | 'reject', reason = '') {
  const status = decision === 'confirm' ? 'confirmed' : 'rejected'
  try {
    // The status trigger creates the blocking ranges inside this transaction.
    await tx.$executeRaw`
      UPDATE public.tblreservations
      SET reservation_status = ${status}, confirmed_at = ${decision === 'confirm' ? new Date() : null}, updated_at = now()
      WHERE id = ${booking}
    `
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2010' && error.meta?.code === '23P01') {
      throw new BookingInputError('A confirmed stay now overlaps this visit. Review facility availability.')
    }
    throw error
  }
  await tx.reservationStatusHistory.create({ data: {
    reservationId: booking, oldStatus: 'pending', newStatus: status, changedBy: actor,
    changeReason: decision === 'reject' ? reason : null,
  } })
  await tx.auditLog.createMany({ data: { userId: actor, action: 'reservation_' + status, entityName: 'tblreservations',
    recordId: String(booking), details: decision === 'reject' ? { reason } : {} } })
}

export function walkInCheckInOpen(row: {
  bookingChannel: string; reservationStatus: string; bookedStartAt: Date; bookedEndAt: Date; guestCount: number | null
}, now = new Date()) {
  return row.bookingChannel === 'walk_in' && row.reservationStatus === 'confirmed' && !!row.guestCount &&
    row.bookedStartAt <= now && row.bookedEndAt > now
}

export async function checkInWalkIn(actor: bigint, id: bigint) {
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'reservations.decide')) AS authorized`
    await lockPaymentBooking(tx, id)
    const booking = await tx.reservation.findUnique({
      where: { id }, select: { bookingChannel: true, reservationStatus: true, bookedStartAt: true, bookedEndAt: true, guestCount: true },
    })
    const now = new Date()
    if (!booking || !walkInCheckInOpen(booking, now)) throw new BookingInputError('This walk-in is no longer eligible for check-in.')
    await tx.reservation.update({ where: { id }, data: { reservationStatus: 'checked_in', checkedInAt: now, updatedAt: now }, select: { id: true } })
    await tx.reservationStatusHistory.create({ data: { reservationId: id, oldStatus: 'confirmed', newStatus: 'checked_in', changedBy: actor } })
    await tx.auditLog.createMany({ data: {
      userId: actor, action: 'walk_in_checked_in', entityName: 'tblreservations', recordId: String(id),
      details: { before: { status: 'confirmed' }, after: { status: 'checked_in' } },
    } })
  })
}

export async function recordReservationCash(actor: bigint, paymentId: bigint, input: unknown) {
  const amount = amountInCents(input)
  if (amount === null) throw new BookingInputError('Enter the actual cash amount received.')
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'payments.cash')) AS authorized`
    const cash = await tx.payment.findFirst({
      where: { id: paymentId, paymentMethod: 'cash', verificationSource: manualCashSource, paymentStatus: 'pending' },
      select: { reservationId: true, amount: true, currency: true },
    })
    const booking = cash?.reservationId && await lockPaymentBooking(tx, cash.reservationId)
    const row = booking && await paymentBooking(booking.customerId, booking.id, tx)
    if (!cash || !row || !payableStates.includes(row.reservationStatus)) {
      throw new BookingInputError('This cash payment is no longer awaiting collection.')
    }
    const { balance, total, downPayment, paid } = reservationMoney(row)
    if (balance === null || cash.currency.trim() !== 'PHP' || amount > balance) {
      throw new BookingInputError('The requested cash amount exceeds the remaining balance.')
    }
    const now = new Date()
    const changed = await tx.payment.updateMany({ where: { id: paymentId, paymentStatus: 'pending', verificationSource: manualCashSource },
      data: { amount: decimalAmount(amount),
        paymentType: total === amount ? 'reservation_full_payment' : paid !== null && downPayment !== null && paid >= downPayment
          ? 'reservation_balance_payment' : 'reservation_down_payment',
        paymentStatus: 'verified', paymentDate: now, verifiedAt: now, verifiedBy: actor } })
    if (!changed.count) throw new BookingInputError('This cash payment has already been resolved.')
    await tx.auditLog.createMany({ data: { userId: actor, action: 'cash_payment_verified', entityName: 'tblpayments',
      recordId: String(paymentId), details: { reservation_id: String(row.id), requested_amount: cash.amount.toFixed(2), received_amount: decimalAmount(amount) } } })
  })
}

export async function collectReservationCash(actor: bigint, id: bigint, input: unknown, key: unknown) {
  const amount = amountInCents(input)
  if (amount === null) throw new BookingInputError('Enter a positive cash amount with up to two decimal places.')
  if (typeof key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key)) {
    throw new BookingInputError('Reopen the reservation before recording cash.')
  }
  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'payments.cash')) AS authorized`
    const locked = await lockPaymentBooking(tx, id)
    if (!locked) throw new BookingInputError('Reservation unavailable.')
    const referenceNumber = 'CASH-' + key
    // The reservation lock serializes both retries and new payment submissions.
    const previous = await tx.payment.findFirst({
      where: { ...linkedPayments(id), referenceNumber, verificationSource: manualCashSource },
      select: { id: true, amount: true },
    })
    if (previous) {
      if (previous.amount.toFixed(2) !== decimalAmount(amount)) {
        throw new BookingInputError('This cash entry was already submitted with a different amount. Reopen the reservation.')
      }
      return String(previous.id)
    }
    if (await pendingPayment(tx, id)) {
      throw new BookingInputError('Resolve the existing payment in progress before recording more cash.')
    }
    const booking = await paymentBooking(locked.customerId, id, tx)
    const plan = booking && paymentPlan(booking)
    if (!plan || amount > (plan.maximum ?? plan.amount)) {
      throw new BookingInputError('The cash amount exceeds the amount that can currently be collected.')
    }
    return String(await insertReceivedCash(tx, actor, id, { ...plan,
      type: plan.type === 'reservation_full_payment' && amount < plan.amount ? 'reservation_balance_payment' : plan.type,
    }, amount, referenceNumber))
  })
}

export async function insertReceivedCash(tx: Prisma.TransactionClient, actor: bigint, id: bigint,
  owner: { reservationId: bigint | null; extensionId: bigint | null; type: string }, amount: bigint, referenceNumber: string) {
  const now = new Date()
  const payment = await tx.payment.create({ data: {
    reservationId: owner.reservationId, extensionId: owner.extensionId, amount: decimalAmount(amount),
    paymentType: owner.type, referenceNumber, paymentMethod: 'cash', verificationSource: manualCashSource,
    paymentStatus: 'verified', paymentDate: now, verifiedAt: now, verifiedBy: actor,
  }, select: { id: true } })
  await tx.auditLog.createMany({ data: {
    userId: actor, action: 'cash_payment_verified', entityName: 'tblpayments', recordId: String(payment.id),
    details: { reservation_id: String(id) },
  } })
  return payment.id
}
