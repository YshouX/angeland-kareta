import { customerDb } from './db'
import { amountInCents, decimalAmount, paymentHref, paymentTypes, sandboxCheckoutSource } from './payment-options'
import { PaymentInputError, pendingPayment } from './payment-mutations'
import { lockPaymentBooking, paymentBooking, paymentPlan } from './payments'
import { checkoutConfig, checkoutOutcome, createCheckout, hostedCheckoutUrl, matchCheckoutOrder, retrieveCheckout, type CheckoutConfig, type Resource } from './paymongo'

const sandboxPayment = (config: CheckoutConfig, customerId?: bigint) => ({
  paymentMethod: 'paymongo', verificationSource: sandboxCheckoutSource,
  reservation: { referenceCode: config.reference, customerId },
})

const checkoutFields = {
  id: true, reservationId: true, amount: true, currency: true, paymentType: true,
  paymentStatus: true, providerCheckoutId: true, createdAt: true,
} as const

export async function startCheckout(customerId: bigint, id: bigint) {
  const config = checkoutConfig()
  if (!config) throw new PaymentInputError('Test online payment is currently unavailable.')
  const paymentId = await customerDb().$transaction(async tx => {
    if (!await lockPaymentBooking(tx, id, customerId)) throw new PaymentInputError('Reservation unavailable.')
    const booking = await paymentBooking(customerId, id, tx)
    if (booking?.referenceCode !== config.reference) throw new PaymentInputError('Reservation unavailable.')
    const pending = await pendingPayment(tx, id)
    if (pending) return pending.id
    const plan = paymentPlan(booking)
    if (!plan || plan.reservationId !== id) throw new PaymentInputError('There is no eligible amount to pay.')
    const payment = await tx.payment.create({ data: {
      reservationId: id, paymentType: plan.type, paymentMethod: 'paymongo',
      amount: decimalAmount(plan.amount), verificationSource: sandboxCheckoutSource,
    }, select: { id: true } })
    return payment.id
  })
  return openCheckout(config, customerId, paymentId)
}

async function openCheckout(config: CheckoutConfig, customerId: bigint, paymentId: bigint) {
  const where = { id: paymentId, ...sandboxPayment(config, customerId) }
  const payment = await customerDb().payment.findFirst({ where, select: { reservationId: true } })
  if (!payment?.reservationId) throw new PaymentInputError('A test checkout is unavailable or another payment is in progress.')
  const reservationId = payment.reservationId
  return customerDb().$transaction(async tx => {
    if (!await lockPaymentBooking(tx, reservationId, customerId)) throw new PaymentInputError('Reservation unavailable.')
    const attempt = await tx.payment.findFirst({ where, select: checkoutFields })
    if (!attempt) throw new PaymentInputError('This test checkout is unavailable.')
    const details = paymentHref(undefined, { payment: String(attempt.id) })
    if (attempt.paymentStatus !== 'pending') return details

    if (attempt.providerCheckoutId) {
      const session = await retrieveCheckout(config, attempt.providerCheckoutId)
      matchCheckoutOrder(session, attempt.id)
      const outcome = checkoutOutcome(session, attempt.amount.toFixed(2), config.live)
      return outcome.status === 'pending' ? hostedCheckoutUrl(session) ?? details : details
    }

    // Keep the payment ID across timeouts so every retry uses the same PayMongo key.
    // PayMongo expires idempotency keys after 24 hours.
    if (Date.now() - +attempt.createdAt >= 86_400_000) {
      throw new PaymentInputError('Ask the test operator to review this incomplete checkout.')
    }
    const booking = await paymentBooking(customerId, reservationId, tx)
    const plan = booking && paymentPlan(booking)
    const amount = amountInCents(attempt.amount.toFixed(2))
    if (!amount || attempt.currency.trim() !== 'PHP' || plan?.reservationId !== reservationId || plan.amount !== amount) {
      throw new PaymentInputError('This payment amount has changed. Ask the test operator to review the checkout.')
    }
    const session = await createCheckout(config, {
      id: String(attempt.id), amount, reservation: config.reference, label: paymentTypes[attempt.paymentType], createdAt: attempt.createdAt,
    })
    matchCheckoutOrder(session, attempt.id)
    const url = hostedCheckoutUrl(session)
    if (!url) throw new Error('PayMongo did not return a hosted checkout URL.')
    await tx.payment.update({ where: { id: attempt.id }, data: { providerCheckoutId: session.id }, select: { id: true } })
    return url
  }, { timeout: 8000 })
}

async function applyCheckout(config: CheckoutConfig, session: Resource) {
  const db = customerDb()
  const payment = await db.payment.findFirst({
    where: { providerCheckoutId: session.id, ...sandboxPayment(config) }, select: checkoutFields,
  })
  if (!payment?.reservationId || payment.currency.trim() !== 'PHP') return null
  matchCheckoutOrder(session, payment.id)
  const outcome = checkoutOutcome(session, payment.amount.toFixed(2), config.live)
  if (outcome.status === 'pending') return outcome
  const reservation = payment.reservationId
  await db.$transaction(async tx => {
    await lockPaymentBooking(tx, reservation)
    const changed = await tx.payment.updateMany({
      where: { id: payment.id, paymentStatus: 'pending' },
      data: outcome.status === 'verified' ? {
        paymentStatus: 'verified', referenceNumber: outcome.reference, paymentDate: outcome.paidAt, verifiedAt: new Date(),
      } : { paymentStatus: outcome.status },
    })
    if (changed.count) await tx.auditLog.createMany({ data: {
      action: 'paymongo_checkout_' + outcome.status, entityName: 'tblpayments', recordId: String(payment.id),
      details: { reservation_id: String(reservation), test_mode: true },
    } })
  })
  return outcome
}

export async function handlePaidCheckout(config: CheckoutConfig, id: string) {
  const payment = await customerDb().payment.findFirst({
    where: { providerCheckoutId: id, paymentStatus: 'pending', ...sandboxPayment(config) }, select: { id: true },
  })
  // A dashboard test event may refer to a sample session with no linked booking.
  if (!payment) return
  const session = await retrieveCheckout(config, id)
  if ((await applyCheckout(config, session))?.status !== 'verified') throw new Error('Payment has not been confirmed by PayMongo.')
}

export async function manageCheckout(customerId: bigint, paymentId: bigint, operation: 'refresh' | 'resume' | 'close') {
  const config = checkoutConfig()
  if (!config) throw new PaymentInputError('Test online payment is currently unavailable.')
  if (operation === 'resume') return { url: await openCheckout(config, customerId, paymentId) }
  const payment = await customerDb().payment.findFirst({
    where: { id: paymentId, ...sandboxPayment(config, customerId) }, select: { providerCheckoutId: true, paymentStatus: true },
  })
  if (!payment) throw new PaymentInputError('This test checkout is unavailable.')
  if (payment.paymentStatus !== 'pending') return { status: payment.paymentStatus }
  if (!payment.providerCheckoutId) throw new PaymentInputError('Resume the test checkout to finish opening it.')
  let session = await retrieveCheckout(config, payment.providerCheckoutId)
  let outcome = await applyCheckout(config, session)
  if (operation === 'close' && outcome?.status === 'pending') {
    try {
      session = await retrieveCheckout(config, payment.providerCheckoutId, true)
    } catch {
      session = await retrieveCheckout(config, payment.providerCheckoutId)
    }
    outcome = await applyCheckout(config, session)
    if (outcome?.status === 'pending') throw new PaymentInputError('PayMongo is still processing this checkout. Check its status again shortly.')
  }
  return { status: outcome?.status, failed: outcome?.status === 'pending' && outcome.failed }
}
