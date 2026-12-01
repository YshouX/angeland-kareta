import type { Prisma } from '@/generated/prisma/client'
import { BookingInputError, bookingReference, buildBookingQuote, fitsParty } from '@/lib/customer/booking'
import { bookingPaymentAmount, type BookingSelection } from '@/lib/customer/booking-options'
import { customerDb } from '@/lib/customer/db'
import { lockFacilityConditions } from '@/lib/customer/facility-availability'
import { facilityId, paxCount } from '@/lib/customer/facility-options'
import { insertWalletTransfer, readWalletTransfer } from '@/lib/customer/payment-mutations'
import { amountInCents, decimalAmount } from '@/lib/customer/payment-options'
import { validateProfile, type Profile } from '@/lib/customer/profile'
import { applyBookingDecision, insertReceivedCash } from './reservation-booking'

const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const guestCategory = 'Walk-in visitor'

export function readWalkInProfile(form: FormData) {
  const { profile, errors } = validateProfile(Object.fromEntries(form), { optionalBirthDate: true })
  const message = Object.values(errors)[0]
  if (message) throw new BookingInputError(message.replaceAll('your ', 'the guest’s '))
  return profile
}

async function getGuest(tx: Prisma.TransactionClient, id: bigint | undefined, profile: Profile | null) {
  if (id) {
    const [guest] = await tx.$queryRaw<{ id: bigint; originLocationId: bigint }[]>`
      SELECT id, origin_location_id AS "originLocationId" FROM public.tblcustomers WHERE id = ${id} FOR UPDATE
    `
    if (!guest) throw new BookingInputError('This customer could not be found. Search again.')
    return guest
  }
  if (!profile) throw new BookingInputError('Select a customer or enter the guest’s information.')
  const phone = profile.contactNumber.replace(/\D/g, '').replace(/^63(9)/, '0$1')
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'walk-in-contact:' + phone}, 0))`
  const [possibleMatch] = await tx.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM public.tblcustomers
    WHERE lower(btrim(first_name)) = lower(${profile.firstName}) AND lower(btrim(last_name)) = lower(${profile.lastName})
      AND regexp_replace(regexp_replace(contact_number, '[^0-9]', '', 'g'), '^639', '09') = ${phone}
    LIMIT 1
  `
  if (possibleMatch) throw new BookingInputError('A customer with this name and contact number already exists. Go back and select the existing customer.')
  const origin = await tx.location.findUnique({ where: { id: BigInt(profile.originLocation) }, select: { id: true, cityMunicipality: true, province: true } })
  if (!origin?.cityMunicipality.trim() || !origin.province.trim()) throw new BookingInputError('Select an available origin location.')
  return tx.customer.create({
    data: {
      firstName: profile.firstName, middleName: profile.middleName || null, lastName: profile.lastName,
      suffix: profile.suffix || null, contactNumber: profile.contactNumber,
      dateOfBirth: profile.dateOfBirth ? new Date(profile.dateOfBirth + 'T00:00:00Z') : null, originLocationId: origin.id,
    },
    select: { id: true, originLocationId: true },
  })
}

function selection(form: FormData) {
  return {
    facility: form.get('facility'), type: form.get('visit'), date: form.get('date'),
    checkout: form.get('checkout') || undefined,
  } as Partial<BookingSelection>
}

async function walkInQuote(db: Prisma.TransactionClient, form: FormData) {
  const pax = paxCount(form.get('pax'))
  if (pax === undefined) throw new BookingInputError('Enter the number of guests.')
  const result = await buildBookingQuote(db, selection(form), 'walk_in')
  const { facility } = result
  if (!facility.capacity || !fitsParty(pax, [{ minimum: facility.minimumCapacity ?? 1, maximum: facility.capacity }])) {
    throw new BookingInputError('The guest count is outside this facility’s capacity.')
  }
  return { ...result, pax }
}

export async function quoteWalkIn(form: FormData) {
  const { quote, window } = await walkInQuote(customerDb(), form)
  return {
    token: quote.token, rate: quote.rate, total: quote.total, depositCents: quote.depositCents, nights: window.nights,
    start: window.start.toISOString(), end: window.end.toISOString(),
  }
}

export async function submitWalkIn(actor: bigint, form: FormData, canConfirm: boolean) {
  const key = form.get('key')
  if (typeof key !== 'string' || !keyPattern.test(key)) throw new BookingInputError('Reopen the walk-in form before submitting.')
  const mode = form.get('customerMode')
  const customerId = mode === 'existing' ? facilityId(form.get('customer')) : undefined
  if (mode !== 'new' && !customerId) throw new BookingInputError('Select an existing customer or enter a new guest.')
  const profile = mode === 'new' ? readWalkInProfile(form) : null
  const method = form.get('method')
  if (method !== 'later' && method !== 'cash' && method !== 'wallet') throw new BookingInputError('Choose a payment option.')
  const transfer = method === 'wallet' ? await readWalletTransfer(form) : null
  const facility = facilityId(form.get('facility'))
  if (!facility) throw new BookingInputError('Choose a facility before submitting.')

  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'reservations.create')) AS authorized`
    if (method === 'cash') await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'payments.cash')) AS authorized`
    if (method === 'wallet') await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'payments.review')) AS authorized`
    if (method === 'cash' && canConfirm) await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'reservations.decide')) AS authorized`
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'walk-in:' + actor + ':' + key}, 0))`
    const outcome = { id: true, referenceCode: true, reservationStatus: true } as const
    const existing = await tx.reservation.findFirst({
      where: { bookingChannel: 'walk_in', submissionKey: key, statusHistory: { some: { oldStatus: null, changedBy: actor } } },
      select: outcome,
    })
    if (existing) return existing

    await lockFacilityConditions(tx)
    const guest = await getGuest(tx, customerId, profile)
    await tx.$queryRaw`SELECT id FROM public.tblfacilities WHERE id = ${facility} FOR NO KEY UPDATE`
    const { quote, window, type, charges, pax } = await walkInQuote(tx, form)
    if (quote.token !== form.get('quote')) throw new BookingInputError('Rates or availability changed. Return to Facility and Visit to check again.')
    const full = amountInCents(form.get('amount')) === BigInt(quote.total)
    const received = method === 'later' ? BigInt(0) : bookingPaymentAmount(quote, full ? 'full' : 'down', form.get('amount'))
    if (received === null || (transfer && transfer.amount !== received)) {
      throw new BookingInputError('Enter an amount at least equal to the minimum payment and no greater than the total.')
    }

    const duplicate = await tx.reservation.findFirst({
      where: {
        customerId: guest.id, reservationStatus: 'pending', bookedStartAt: window.start, bookedEndAt: window.end,
        items: { some: { facilityId: facility, rateUnit: { not: 'add_on' } } },
      },
      select: { referenceCode: true },
    })
    if (duplicate) throw new BookingInputError('This customer already has a pending reservation for that visit. Review ' + duplicate.referenceCode + '.')
    const category = await tx.touristCategory.findUnique({ where: { categoryName: guestCategory }, select: { id: true } })
    if (!category) throw new BookingInputError('Walk-in booking setup is incomplete. Contact the system administrator.')
    const reservation = await tx.reservation.create({
      data: {
        referenceCode: bookingReference(), customerId: guest.id, originLocationId: guest.originLocationId, touristCategoryId: category.id,
        bookingChannel: 'walk_in', bookedStartAt: window.start, bookedEndAt: window.end, guestCount: pax, submissionKey: key,
        bookingCharges: charges,
        items: { create: { facilityId: facility, unitRateAtBooking: decimalAmount(BigInt(quote.rate)), rateUnit: type } },
        statusHistory: { create: { newStatus: 'pending', changedBy: actor } },
      },
      select: outcome,
    })
    await tx.auditLog.createMany({ data: {
      userId: actor, action: 'walk_in_reservation_created', entityName: 'tblreservations', recordId: String(reservation.id),
      details: { booking_channel: 'walk_in' },
    } })
    const paymentType = received === BigInt(quote.total) ? 'reservation_full_payment' : 'reservation_down_payment'
    if (method === 'cash') {
      await insertReceivedCash(tx, actor, reservation.id, { reservationId: reservation.id, extensionId: null, type: paymentType }, received, 'CASH-' + key)
      if (canConfirm) {
        await applyBookingDecision(tx, actor, reservation.id, 'confirm')
        return { ...reservation, reservationStatus: 'confirmed' }
      }
    } else if (transfer) {
      const payment = await insertWalletTransfer(tx, transfer, { reservationId: reservation.id, extensionId: null, paymentType })
      await tx.auditLog.createMany({ data: {
        userId: actor, action: 'payment_proof_submitted', entityName: 'tblpayments', recordId: String(payment.id),
        details: { reservation_id: String(reservation.id) },
      } })
    }
    return reservation
  })
}
