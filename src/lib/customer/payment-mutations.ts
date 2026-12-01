import { Prisma } from '@/generated/prisma/client'
import { manilaDate, validDate } from '@/lib/admin/report-filters'
import { facilityId } from './facility-options'
import { amountInCents, decimalAmount, manualReference } from './payment-options'
import { decodeProof, walletSettings } from './payment-proof'
import { linkedPayments, lockPaymentBooking, manualSource, payableStates, paymentBooking, paymentPlan } from './payments'
import { customerDb } from './db'
import { reservationMoney } from './reservation-payment'

export class PaymentInputError extends Error {}

export async function readWalletTransfer(data: FormData) {
  const wallet = walletSettings()
  const reference = manualReference(data.get('reference'))
  const amount = amountInCents(data.get('amount'))
  const paidOn = data.get('paidOn')
  if (!wallet) throw new PaymentInputError('E-wallet payments are currently unavailable.')
  if (!reference || !amount || !validDate(paidOn) || paidOn > manilaDate()) {
    throw new PaymentInputError('Enter a valid transfer reference, amount, and payment date.')
  }
  const proof = await decodeProof(data.get('proof'))
  if (!proof) throw new PaymentInputError('Choose a readable JPG, PNG, or WebP image up to 4 MB.')
  return { wallet, reference, amount, paidOn, proof }
}

export async function insertWalletTransfer(tx: Prisma.TransactionClient, transfer: Awaited<ReturnType<typeof readWalletTransfer>>,
  owner: { reservationId: bigint | null; extensionId: bigint | null; paymentType: string }) {
  const { wallet, reference, amount, paidOn, proof } = transfer
  const aliases = wallet.provider === 'maya' ? ['maya', 'paymaya'] : ['gcash']
  const normalized = reference.replace(/[^A-Z0-9]/g, '')
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${'wallet:' + wallet.provider + ':' + normalized}, 0))`
  const [duplicate] = await tx.$queryRaw<{ found: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM public.tblpayments
      WHERE lower(btrim(payment_method)) IN (${Prisma.join(aliases)})
        AND regexp_replace(upper(reference_number), '[^A-Z0-9]', '', 'g') = ${normalized}
        AND payment_status IN ('pending', 'verified', 'refunded')
    ) AS found
  `
  if (duplicate.found) throw new PaymentInputError('That transfer reference has already been submitted.')
  try {
    return await tx.payment.create({ data: {
      ...owner, amount: decimalAmount(amount), paymentMethod: wallet.provider, referenceNumber: reference,
      verificationSource: manualSource, paymentDate: new Date(paidOn + 'T00:00:00+08:00'),
      proof: { create: { image: new Uint8Array(proof) } },
    }, select: { id: true } })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new PaymentInputError('That transfer reference has already been submitted.')
    }
    throw error
  }
}

export async function pendingPayment(db: Prisma.TransactionClient, id: bigint) {
  return db.payment.findFirst({
    where: { ...linkedPayments(id), paymentStatus: 'pending' },
    orderBy: { id: 'desc' }, select: { id: true, providerCheckoutId: true },
  })
}

export async function submitPaymentProof(identity: { customerId: string; userId: string }, data: FormData) {
  const id = facilityId(data.get('reservation'))
  const customerId = BigInt(identity.customerId)
  const db = customerDb()
  if (!id || !await db.reservation.findFirst({ where: { id, customerId }, select: { id: true } })) {
    throw new PaymentInputError('Reservation unavailable.')
  }
  const transfer = await readWalletTransfer(data)
  return db.$transaction(async tx => {
    if (!await lockPaymentBooking(tx, id, customerId)) throw new PaymentInputError('Reservation unavailable.')
    if (await pendingPayment(tx, id)) throw new PaymentInputError('This reservation already has a payment in progress.')
    const booking = await paymentBooking(customerId, id, tx)
    const plan = booking && paymentPlan(booking)
    if (!plan || transfer.amount > (plan.maximum ?? plan.amount) || (plan.maximum !== undefined && transfer.amount < plan.amount)) {
      throw new PaymentInputError('The amount you can pay has changed. Reopen this form to see the new amount.')
    }
    const paymentType = plan.type === 'reservation_full_payment' && transfer.amount < plan.amount ? 'reservation_balance_payment' : plan.type
    const payment = await insertWalletTransfer(tx, transfer, { reservationId: plan.reservationId, extensionId: plan.extensionId, paymentType })
    await tx.auditLog.createMany({ data: { userId: BigInt(identity.userId), action: 'payment_proof_submitted',
      entityName: 'tblpayments', recordId: String(payment.id), details: { reservation_id: String(id) } } })
    return payment.id.toString()
  })
}

export async function reviewPaymentProof(actor: bigint, paymentId: bigint, decision: 'approve' | 'reject', reason: string) {
  if (decision !== 'approve' && decision !== 'reject') throw new PaymentInputError('Select a review decision.')
  reason = reason.trim()
  if (decision === 'reject' && (reason.length < 5 || reason.length > 500 || reason.includes('\0'))) {
    throw new PaymentInputError('Enter a rejection reason of 5 to 500 characters.')
  }
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${actor}, 'payments.review')) AS authorized`
    const payment = await tx.payment.findFirst({ where: { id: paymentId, verificationSource: manualSource, proof: { isNot: null } }, select: {
      id: true, reservationId: true, amount: true, currency: true,
      reservationExtension: { select: { reservationId: true, extensionStatus: true } },
    } })
    const id = payment?.reservationId ?? payment?.reservationExtension?.reservationId
    const locked = id && await lockPaymentBooking(tx, id)
    if (!locked || !payment) throw new PaymentInputError('Payment proof unavailable.')
    if (decision === 'approve') {
      const booking = await paymentBooking(locked.customerId, locked.id, tx)
      const balance = booking && payableStates.includes(booking.reservationStatus) ? reservationMoney(booking).balance : null
      const amount = amountInCents(payment.amount.toFixed(2))
      if (balance === null || !amount || amount > balance || payment.currency.trim() !== 'PHP' ||
        (payment.reservationExtension && payment.reservationExtension.extensionStatus !== 'approved')) {
        throw new PaymentInputError('This payment exceeds the eligible balance. Review the reservation before resolving the submission.')
      }
    }
    const status = decision === 'approve' ? 'verified' : 'rejected'
    const updated = await tx.payment.updateMany({
      where: { id: paymentId, paymentStatus: 'pending', verificationSource: manualSource },
      data: { paymentStatus: status, verifiedAt: new Date(), verifiedBy: actor,
        rejectionReason: decision === 'reject' ? reason : null },
    })
    if (!updated.count) throw new PaymentInputError('This payment has already been reviewed.')
    await tx.auditLog.createMany({ data: { userId: actor, action: decision === 'approve' ? 'payment_proof_verified' : 'payment_proof_rejected',
      entityName: 'tblpayments', recordId: paymentId.toString(), details: {
        reservation_id: String(locked.id), before: { status: 'pending' }, after: { status },
        ...(decision === 'reject' && { reason }),
      } } })
  })
}
