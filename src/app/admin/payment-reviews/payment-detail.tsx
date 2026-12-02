import { randomUUID } from 'node:crypto'
import { LoadingImage } from '@/components/shared/loading-image'
import Link from 'next/link'
import { Banknote, CalendarClock, CalendarDays, CircleCheck, ClipboardList, Clock, House, Info, Maximize2,
  ReceiptText, UserRound, UserRoundCheck, Wallet, X, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { adminPaymentHref, type AdminPaymentFilters } from '@/lib/admin/payment-filters'
import { loadAdminBalanceDetail, loadAdminPaymentDetail } from '@/lib/admin/payments'
import { paymentProgressPercent, pesos } from '@/lib/customer/balance'
import { manualCashSource, methodLabel, paymentReference, paymentTypes, transactionStatus, transactionStatuses } from '@/lib/customer/payment-options'
import { manualSource, payableStates } from '@/lib/customer/payments'
import { dateText } from '@/lib/customer/reservation-options'
import { recordedMoney } from '@/lib/customer/reservation-payment'
import { CashForm, ReviewForm } from './review-form'

export const balanceLabel = (cents: bigint | null) => cents === null ? 'Unavailable' : pesos(cents)

function PaymentStatusBadge({ label, status, icon: Icon }: { label: string; status?: string; icon?: LucideIcon }) {
  return <span className={Icon ? 'admin-status-badge inline-flex! max-w-full items-center gap-1.5 rounded-full! font-semibold' : 'admin-status-badge'} data-status={status}>
    {Icon && <Icon size={15} className="shrink-0" aria-hidden />}
    <span className="wrap-anywhere">{label}</span>
  </span>
}

export function TransactionBadge({ record, withIcon = false }: { record: Parameters<typeof transactionStatus>[0]; withIcon?: boolean }) {
  const status = transactionStatus(record)
  const verified = status === 'verified' || status === 'paid'
  const pending = status === 'review' || status === 'processing'
  const rejected = status === 'rejected' || status === 'failed'
  const label = status === 'review' ? record.verificationSource === manualCashSource ? 'Cash due' : 'Pending Review' : transactionStatuses[status]
  return <PaymentStatusBadge label={label}
    status={verified ? 'confirmed' : pending ? 'pending' : rejected ? withIcon ? 'rejected' : 'no_show' : undefined}
    icon={withIcon ? verified ? CircleCheck : pending ? Clock : rejected ? X : Info : undefined} />
}

function Overview({ label, amount, status, stackStatusOnMobile = false, children }: {
  label: string; amount: string; status: ReactNode; stackStatusOnMobile?: boolean; children?: ReactNode
}) {
  return <section className="grid min-w-0 gap-3 rounded-panel border border-line bg-field p-4 sm:p-5">
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 ${stackStatusOnMobile ? 'max-sm:flex-col' : ''}`}>
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
        <p className="mt-1 text-3xl leading-tight font-bold wrap-anywhere text-forest tabular-nums sm:text-4xl">{amount}</p>
      </div>
      {status}
    </div>
    {children}
  </section>
}

function PaymentTag({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-ivory px-2.5 py-1 text-xs text-ink">
    <Icon size={14} className="shrink-0 text-forest" aria-hidden /><span className="wrap-anywhere">{children}</span>
  </span>
}

function Facts({ rows }: { rows: [LucideIcon, string, ReactNode][] }) {
  return <dl className="grid min-w-0 gap-x-6 gap-y-3 py-1 sm:grid-cols-2">
    {rows.map(([Icon, label, value]) => <div className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] content-start items-start gap-x-2.5" key={label}>
      <dt className="col-start-2 row-start-1 text-xs text-muted">{label}</dt>
      <Icon size={16} className="col-start-1 row-start-1 mt-0.5 text-forest" aria-hidden />
      <dd className="col-start-2 text-sm font-medium wrap-anywhere text-ink">{value}</dd>
    </div>)}
  </dl>
}

function PaymentSummary({ title, total, paid, balance }: { title: string; total: bigint | null; paid: bigint | null; balance: bigint | null }) {
  const percent = paymentProgressPercent(total, paid)
  return <section className="grid min-w-0 gap-3 border-t border-line pt-4">
    <h3 className="text-base font-bold text-forest">{title}</h3>
    <dl className="grid gap-1 text-sm">
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt className="text-muted">Total reservation charges</dt>
        <dd className="ms-auto wrap-anywhere tabular-nums">{balanceLabel(total)}</dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-3">
        <dt className="text-muted">Verified payments</dt>
        <dd className="ms-auto wrap-anywhere tabular-nums">{balanceLabel(paid)}</dd>
      </div>
    </dl>
    <div className="grid gap-1.5 text-xs text-muted">
      {percent === null ? <p>Payment progress unavailable</p> : <>
        <progress aria-label="Verified payment progress" max={100} value={percent}
          className="h-2 w-full appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-forest [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-forest" />
        <p>{percent}% paid · verified payments only</p>
      </>}
    </div>
    <dl className="border-t border-line pt-3 text-forest">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <dt className="text-sm font-bold sm:text-base">Remaining balance</dt>
        <dd className="ms-auto text-xl font-bold wrap-anywhere tabular-nums sm:text-2xl">{balanceLabel(balance)}</dd>
      </div>
    </dl>
  </section>
}

function PaymentNotice({ icon: Icon, title, children, warning = false }: { icon: LucideIcon; title: string; children: ReactNode; warning?: boolean }) {
  return <div className={`flex min-w-0 items-start gap-3 rounded-panel border p-3 text-sm ${warning
    ? 'border-current/20 bg-[var(--status-amber-bg)] text-[var(--status-amber-ink)]'
    : 'border-line bg-explore text-forest'}`}>
    <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
    <div><p className="font-bold">{title}</p><p>{children}</p></div>
  </div>
}

export async function TransactionDetail({ id, canCash, canReview }: { id: bigint; canCash: boolean; canReview: boolean }) {
  const details = await loadAdminPaymentDetail(id)
  if (!details) return <p role="status" className="text-muted">This payment could not be found.</p>
  const { payment, booking, money } = details
  const cash = payment.verificationSource === manualCashSource
  const cashDue = cash && payment.paymentStatus === 'pending'
  const verified = payment.paymentStatus === 'verified'
  const proof = payment.verificationSource === manualSource && payment.proof
  const actionable = payment.paymentStatus === 'pending' && (proof || (cash && payableStates.includes(booking.reservationStatus)))
  const amount = recordedMoney(payment.amount, payment.currency)
  const proofHref = '/api/customer/payments/' + id + '/proof?review=1'
  return <>
    <Overview label={verified ? 'Recorded amount' : 'Submitted amount'} amount={amount} status={<TransactionBadge record={payment} withIcon />}>
      {cashDue && <p className="text-sm text-muted">Expected at the resort, not yet received.</p>}
      <div className="flex flex-wrap gap-2">
        <PaymentTag icon={Wallet}>{paymentTypes[payment.paymentType] ?? payment.paymentType}</PaymentTag>
        <PaymentTag icon={cash || payment.paymentMethod === 'cash' ? Banknote : Wallet}>{methodLabel(payment)}</PaymentTag>
      </div>
    </Overview>
    <Facts rows={[
      [ReceiptText, 'Payment reference', paymentReference(payment)],
      [ClipboardList, 'Reservation reference', booking.referenceCode],
      [UserRound, 'Customer', `${booking.customer.firstName} ${booking.customer.lastName}`],
      [CalendarClock, 'Submitted on', dateText(payment.createdAt)],
      [CalendarDays, 'Payment date', payment.paymentDate ? dateText(payment.paymentDate) : <em className="text-muted">Not yet recorded</em>],
      ...(verified || payment.verifier?.displayName ? [[UserRoundCheck, verified || cash ? 'Recorded by' : 'Reviewed by',
        payment.verifier?.displayName || 'Not recorded'] as [LucideIcon, string, string]] : []),
    ]} />
    <PaymentSummary title="Reservation Balance" {...money} />
    {cashDue && <PaymentNotice icon={Banknote} title="Cash payment pending" warning>
      Record the actual amount received from the customer at the resort.
    </PaymentNotice>}
    {payment.rejectionReason && <div className="rounded-field border border-line p-3">
      <h3 className="font-bold text-ink">Rejection reason</h3><p className="mt-1 wrap-anywhere text-sm">{payment.rejectionReason}</p>
    </div>}
    {proof && canReview && <section className="grid gap-2" aria-label="Submitted payment proof">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="font-bold text-forest">Payment proof</h3>
        <a href={proofHref} className="admin-text-action min-h-11!" target="_blank" rel="noopener noreferrer">
          <Maximize2 size={16} aria-hidden />Open payment proof<span className="sr-only"> (new tab)</span>
        </a>
      </div>
      {payment.referenceNumber && <p className="wrap-anywhere text-sm text-muted">Transfer reference · {payment.referenceNumber}</p>}
      <LoadingImage src={proofHref} alt="Customer-submitted payment proof" fill unoptimized className="object-contain"
        frameClassName="h-56 w-full overflow-hidden rounded-field border border-line bg-explore" fallback="Proof image unavailable" />
    </section>}
    {actionable && (cash ? canCash : canReview) && <ReviewForm key={String(id)} id={String(id)} cashAmount={cash ? payment.amount.toFixed(2) : undefined} amount={amount} />}
  </>
}

export async function BalanceDetail({ id, filters, canCash }: { id: bigint; filters: AdminPaymentFilters; canCash: boolean }) {
  const details = await loadAdminBalanceDetail(id)
  if (!details) return <p role="status" className="text-muted">This reservation could not be found.</p>
  const { booking, money, pending, plan } = details
  const paidInFull = money.status === 'Paid in Full'
  const processing = money.status === 'Processing'
  const balancePending = money.status === 'Payment Pending Review'
  return <>
    <Overview label="Remaining balance" amount={balanceLabel(money.balance)} stackStatusOnMobile
      status={<PaymentStatusBadge label={money.status}
        status={paidInFull ? 'confirmed' : money.status === 'Balance Unavailable' ? undefined : 'pending'}
        icon={paidInFull ? CircleCheck : balancePending || processing ? Clock : money.status === 'Balance Unavailable' ? Info : Wallet} />} />
    <Facts rows={[
      [ClipboardList, 'Reservation reference', booking.referenceCode],
      [UserRound, 'Customer', `${booking.customer.firstName} ${booking.customer.lastName}`],
      [House, 'Facility', [...new Set(booking.items.map(item => item.facility.name))].join(', ') || 'Unrecorded'],
      [CalendarDays, 'Visit date', dateText(booking.bookedStartAt)],
    ]} />
    <PaymentSummary title="Payment Summary" {...money} />
    {pending ? <>
      <PaymentNotice icon={Clock} title={processing ? 'Payment processing' : 'Payment awaiting review'} warning>
        This reservation has a payment awaiting processing.
      </PaymentNotice>
      <Link href={adminPaymentHref(filters, { payment: String(pending.id) })} scroll={false} className="admin-button min-h-11! w-full border-forest! sm:w-fit">
        <ReceiptText size={17} aria-hidden />View pending payment
      </Link>
    </> : plan && canCash ? <CashForm key={String(id)} id={String(id)} filters={filters} maximum={String(plan.maximum ?? plan.amount)} requestKey={randomUUID()}
      label={paymentTypes[plan.type]} />
      : !plan && (money.balance !== null && money.balance > 0 && booking.reservationStatus === 'pending'
        ? <PaymentNotice icon={Info} title="Awaiting reservation confirmation">
          The remaining balance can be collected once the reservation is confirmed.
        </PaymentNotice>
        : !paidInFull && <p className="text-sm text-muted">{money.balance === null ? 'Review the recorded charges before collecting a payment.'
          : 'There is no collectible amount on this reservation.'}</p>)}
  </>
}

export function PaymentDetailSkeleton({ transaction }: { transaction: boolean }) {
  return <div role="status" className="grid gap-4 sm:gap-5">
    <span className="sr-only">Loading payment details…</span>
    <div className="grid gap-3 rounded-panel border border-line bg-field p-4 sm:p-5">
      <Skeleton className="h-3 w-28" />
      <Skeleton className="h-9 w-36" />
      {transaction && <Skeleton className="h-6 w-40 rounded-full" />}
    </div>
    <div className="grid gap-3 py-1 sm:grid-cols-2">
      {Array.from({ length: transaction ? 6 : 4 }, (_, index) => <div key={index} className="grid gap-1.5 ps-7">
        <Skeleton className="h-3 w-24" /><Skeleton className="h-4 w-3/4" />
      </div>)}
    </div>
    <div className="grid gap-3 border-t border-line pt-4">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-6 w-36 justify-self-end" />
    </div>
  </div>
}
