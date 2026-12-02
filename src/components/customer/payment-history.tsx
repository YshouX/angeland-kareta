import Link from 'next/link'
import { LoadingImage } from '@/components/shared/loading-image'
import { AlertCircle, ArrowRight, Banknote, CalendarDays, ChevronLeft, ChevronRight, CircleCheck, CirclePercent, ClipboardList, Clock3, FileImage, House, Info, LogIn, LogOut, ReceiptText, SearchX, Smartphone, Wallet, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { paymentProgressPercent, pesos } from '@/lib/customer/balance'
import { dateText, reservationsPath, timeText } from '@/lib/customer/reservation-options'
import { amountInCents, customerPaymentLabels as labels, customerTransactionLabel, decimalAmount, methodLabel,
  paymentHref, paymentReference, paymentTypes, sandboxCheckoutSource, transactionStatus, type PaymentFilters } from '@/lib/customer/payment-options'
import { recordedMoney } from '@/lib/customer/reservation-payment'
import { paymentPlan, type loadCustomerFunds, type loadPayment, type loadTransactions } from '@/lib/customer/payments'
import { CheckoutActions, HostedCheckoutForm, PaymentPanel, WalletPaymentForm } from './payment-panel'
import { StatusBadge } from './status-badge'

type Funds = Awaited<ReturnType<typeof loadCustomerFunds>>
type Transactions = Awaited<ReturnType<typeof loadTransactions>>
type Payment = NonNullable<Awaited<ReturnType<typeof loadPayment>>>
const money = (amount: bigint | null) => amount === null ? 'Unavailable' : pesos(amount)
export const proofPath = (id: string) => '/api/customer/payments/' + id + '/proof'

export function PaymentSummary({ funds }: { funds: Funds }) {
  return <dl className="customer-panel payment-summary" aria-label="Payment summary">
    <div><dt><Wallet size={15} aria-hidden="true" />{labels.remaining}</dt><dd>{funds.unpriced && !funds.outstanding ?
      'Unavailable' : money(funds.outstanding)}</dd>{funds.unpriced > 0 && <small>Some totals are unavailable</small>}</div>
    <div><dt><Clock3 size={15} aria-hidden="true" />Payments under review</dt><dd>{money(funds.awaiting)}</dd></div>
    <div><dt><CircleCheck size={15} aria-hidden="true" />{labels.confirmedTotal}</dt><dd>{money(funds.paid)}</dd></div>
  </dl>
}

function EmptyPaymentState({ filters, balances = false }: { filters: PaymentFilters; balances?: boolean }) {
  const filtered = !!(filters.q || filters.reservation || filters.method || filters.status || filters.from)
  const Icon = balances ? CircleCheck : filtered ? SearchX : ReceiptText
  return <div className="customer-panel reservation-empty">
    <span className="reservation-empty-icon"><Icon size={23} aria-hidden="true" /></span>
    <h2>{balances ? 'No remaining balances' : filtered ? 'No matching payments' : 'No payments yet'}</h2>
    <p>{balances ? 'You have no reservation balances to pay.' : filtered ?
      'Try a different search or clear the filters.' : 'Payments will appear here once they are recorded.'}</p>
    {filtered && <Link className="customer-button" href={paymentHref()}>Clear All</Link>}
    {!filtered && !balances && <Link className="customer-button customer-primary" href={reservationsPath}>View Reservations</Link>}
  </div>
}

export function PaymentTransactions({ filters, transactions }: { filters: PaymentFilters; transactions: Transactions }) {
  if (!transactions.rows.length) return <EmptyPaymentState filters={filters} />
  return <>
    <p className="payment-results" role="status">{transactions.total} {transactions.total === 1 ? 'payment' : 'payments'}</p>
    <table className="customer-panel payment-table" role="table" aria-label="Payments">
      <thead role="rowgroup"><tr role="row">{['Payment reference', 'Reservation', 'Payment or submission date', 'Payment type',
        'Method', 'Amount', 'Payment status', 'Action'].map(title => <th key={title} role="columnheader" scope="col">{title}</th>)}</tr></thead>
      <tbody role="rowgroup">{transactions.rows.map(row => {
        const ref = paymentReference(row)
        return <tr key={row.id} role="row">
          <td className="payment-reference" role="cell"><strong>{ref}</strong></td>
          <td className="payment-reservation" role="cell"><Link href={reservationsPath + '/' + row.reservationId}>{row.reservationReference}</Link></td>
          <td className="payment-date" role="cell">
            {row.usesSubmissionDate && <span>{row.hasProof || row.paymentStatus === 'pending' ? 'Submitted on ' : 'Recorded on '}</span>}
            {dateText(row.paymentDate)}
          </td>
          <td className="payment-type" role="cell">{paymentTypes[row.paymentType] ?? row.paymentType}</td>
          <td className="payment-method" role="cell">{methodLabel(row)}</td>
          <td className="payment-amount" role="cell">{row.currency.trim() === 'PHP' ? money(amountInCents(row.amount)) : row.currency.trim() + ' ' + row.amount}</td>
          <td className="payment-status" role="cell"><StatusBadge status={customerTransactionLabel(row, row.hasProof)} /></td>
          <td className="payment-action" role="cell">
            <Link href={paymentHref(filters, { payment: row.id })} scroll={false} prefetch={false} className="customer-button"
              aria-label={'View Details for ' + ref}>View Details<ChevronRight size={15} aria-hidden="true" /></Link>
          </td>
        </tr>
      })}</tbody>
    </table>
    {transactions.pages > 1 && <nav className="reservation-pagination" aria-label="Payment results pages">
      {transactions.page > 1 && <Link className="customer-button" href={paymentHref({ ...filters, page: transactions.page - 1 })}><ChevronLeft size={16} />Previous</Link>}
      <span>Page {transactions.page} of {transactions.pages}</span>
      {transactions.page < transactions.pages && <Link className="customer-button" href={paymentHref({ ...filters, page: transactions.page + 1 })}>Next<ChevronRight size={16} /></Link>}
    </nav>}
  </>
}

function BookingMoney({ total, paid, balance }: { total: bigint | null; paid: bigint | null; balance: bigint | null }) {
  const percent = paymentProgressPercent(total, paid)
  return <div className="payment-financial-summary">
    <dl className="payment-balance-facts">
      <div><dt>Total charges</dt><dd>{money(total)}</dd></div>
      <div><dt>{labels.confirmedTotal}</dt><dd>{money(paid)}</dd></div>
      <div className="payment-remaining"><dt>{labels.remaining}</dt><dd>{money(balance)}</dd></div>
    </dl>
    {percent === null ? <p className="payment-progress-caption">Payment progress unavailable</p> :
      <div className="payment-progress">
        <p className="payment-progress-caption"><span>{percent}% paid</span><span>{money(paid)} of {money(total)}</span></p>
        <progress aria-label="Payment progress" value={percent} max={100} />
      </div>}
  </div>
}

function PaymentFact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return <div className="payment-detail-fact">
    <dt><Icon size={16} aria-hidden="true" />{label}</dt>
    <dd>{children}</dd>
  </div>
}

function PaymentNotice({ icon: Icon, title, children, verified = false }: {
  icon: LucideIcon; title: string; children: ReactNode; verified?: boolean
}) {
  return <p className={`payment-notice${verified ? ' payment-confirmation' : ''}`}>
    <Icon size={18} aria-hidden="true" /><span><strong>{title}</strong>{' '}{children}</span>
  </p>
}

export function OutstandingBalances({ funds, filters, checkoutReference, walletEnabled }: {
  funds: Funds; filters: PaymentFilters; checkoutReference?: string; walletEnabled: boolean
}) {
  if (!funds.balances.length) return <EmptyPaymentState filters={filters} balances />
  return <div className="payment-balance-list">{funds.balances.map(row => {
    const id = String(row.id)
    const names = [...new Set(row.items.map(item => item.facility.name))]
    const plan = paymentPlan(row)
    const hosted = row.referenceCode === checkoutReference && plan?.reservationId === row.id
    const available = !row.pending && !!plan && (walletEnabled || hosted)
    const state = row.pending ? (row.pending.cash ? labels.cashDue : row.pending.manual ? labels.review : 'Processing') :
      row.money.balance === null ? 'Balance unavailable' : row.money.paid && row.money.paid > 0 ? labels.partiallyPaid : 'Unpaid'
    const arrival = dateText(row.bookedStartAt)
    const departure = dateText(row.bookedEndAt)
    return <article key={id} className="customer-panel payment-balance-card">
      <header><div><h2>{names.join(', ') || 'Facility unavailable'}</h2><p>{row.referenceCode}</p></div>
        <StatusBadge status={state} icon={state === labels.partiallyPaid ? CirclePercent : state === 'Balance unavailable' ? Info : Clock3} /></header>
      <p className="payment-visit">
        <span><CalendarDays size={16} aria-hidden="true" />{arrival}{departure !== arrival && ` – ${departure}`}</span>
        <span><Clock3 size={16} aria-hidden="true" />{timeText(row.bookedStartAt)} – {timeText(row.bookedEndAt)}</span>
      </p>
      <BookingMoney {...row.money} />
      {row.pending ? <PaymentNotice icon={Clock3} title={row.pending.cash ? labels.cashDue + '.' :
        row.pending.manual ? labels.review + '.' : 'PayMongo payment processing.'}>
        {row.pending.cash ? `Pay ${row.pending.cashAmount === null ? 'in cash' : money(row.pending.cashAmount)} at the resort and give staff your reservation reference.` : row.pending.manual ?
          'Your balance will update once the resort confirms your payment.' : 'Wait for PayMongo to confirm this payment before paying again.'}
      </PaymentNotice> : row.money.balance === null ? <PaymentNotice icon={Info} title="Balance unavailable.">
        Contact the resort to check how much you owe.
      </PaymentNotice> : available ? <PaymentNotice icon={Wallet} title="Balance due.">
        Choose how to pay the remaining amount.
      </PaymentNotice> : !plan && row.reservationStatus === 'pending' ? <PaymentNotice icon={Clock3} title="Awaiting reservation confirmation.">
        The remaining balance can be collected once the resort confirms the reservation.
      </PaymentNotice> : <PaymentNotice icon={Info} title="Balance due.">Contact the resort to ask how to pay.</PaymentNotice>}
      <div className="payment-actions payment-balance-actions">
        {available && <Link className="customer-button customer-primary" href={paymentHref(filters, { pay: id })} scroll={false}>See payment options</Link>}
        <Link className="customer-button" href={row.pending ? paymentHref(filters, { payment: String(row.pending.firstId) }) :
          paymentHref({ ...filters, tab: 'transactions', reservation: id })} scroll={!row.pending}>
          <Wallet size={17} aria-hidden="true" />View Payment Details
        </Link>
        <Link className="customer-button" href={reservationsPath + '/' + id}><ArrowRight size={17} aria-hidden="true" />View Reservation</Link>
      </div>
    </article>
  })}</div>
}

export function TransactionPanel({ data, filters, submitted, checkoutEnabled, walletEnabled }: {
  data: Payment; filters: PaymentFilters; submitted: boolean; checkoutEnabled: boolean; walletEnabled: boolean
}) {
  const { payment, booking, money: totals } = data
  const status = transactionStatus(payment)
  const testCheckout = payment.verificationSource === sandboxCheckoutSource
  const label = customerTransactionLabel(payment, !!payment.proof)
  const id = String(payment.id)
  const bookingId = String(booking.id)
  const method = methodLabel(payment)
  const cashDue = method === 'Cash' && status === 'review'
  const verified = status === 'verified' || status === 'paid'
  const wallet = payment.proof || ['GCash', 'Maya', 'E-wallet'].includes(method)
  const proofSubmitted = submitted && status === 'review' && !!payment.proof
  const StatusIcon = verified ? CircleCheck : status === 'review' || status === 'processing' ? Clock3 : AlertCircle
  const ref = paymentReference(payment)
  const amount = recordedMoney(payment.amount, payment.currency)
  const type = paymentTypes[payment.paymentType] ?? payment.paymentType
  const plan = paymentPlan(booking)
  const retry = (status === 'rejected' || status === 'failed' || status === 'cancelled') &&
    !!plan && (walletEnabled || (checkoutEnabled && plan.reservationId === booking.id)) && !totals.pending
  return <PaymentPanel centered title="Payment details" back={paymentHref(filters)}>
    {proofSubmitted && <p className="payment-notice payment-confirmation" role="status"><CircleCheck size={18} aria-hidden="true" />
      <span><strong>Proof received.</strong> We’ll review your payment.</span></p>}
    <div className="payment-detail-overview">
      <div className="payment-detail-amount">
        <div><p>{status === 'paid' ? 'Recorded amount' : verified ? 'Amount paid' : cashDue ? 'Amount to pay at resort' :
          status === 'processing' || status === 'failed' ? 'Submitted amount' : 'Amount submitted'}</p><strong>{amount}</strong></div>
        <StatusBadge status={label} icon={StatusIcon} />
      </div>
    </div>
    <dl className="payment-panel-facts">
      <PaymentFact icon={ReceiptText} label="Payment reference">{ref}</PaymentFact>
      <PaymentFact icon={CalendarDays} label="Payment date">{cashDue ? 'Not yet paid' : payment.paymentDate ? dateText(payment.paymentDate) : 'Not recorded'}</PaymentFact>
      {(status === 'review' || payment.proof) &&
        <PaymentFact icon={CalendarDays} label="Submitted on">{dateText(payment.createdAt)}</PaymentFact>}
      <PaymentFact icon={method === 'Cash' ? Banknote : wallet ? Smartphone : Wallet} label="Payment method">{method}</PaymentFact>
      <PaymentFact icon={Wallet} label="Payment type">{type}</PaymentFact>
      {payment.verifiedAt && status !== 'processing' && <PaymentFact icon={status === 'rejected' ? CalendarDays : CircleCheck}
        label={status === 'rejected' ? 'Reviewed on' : status === 'paid' ? 'Verified on' : 'Confirmed on'}>{dateText(payment.verifiedAt)}</PaymentFact>}
    </dl>
    <section className="payment-panel-section" aria-label="Reservation">
      <dl className="payment-panel-facts">
        <PaymentFact icon={ClipboardList} label="Reservation reference">{booking.referenceCode}</PaymentFact>
        <PaymentFact icon={House} label="Facility">{[...new Set(booking.items.map(item => item.facility.name))].join(', ') || 'Facility unavailable'}</PaymentFact>
        <PaymentFact icon={LogIn} label="Check-in"><time dateTime={booking.bookedStartAt.toISOString()}>
          {dateText(booking.bookedStartAt)}<small>{timeText(booking.bookedStartAt)}</small>
        </time></PaymentFact>
        <PaymentFact icon={LogOut} label="Check-out"><time dateTime={booking.bookedEndAt.toISOString()}>
          {dateText(booking.bookedEndAt)}<small>{timeText(booking.bookedEndAt)}</small>
        </time></PaymentFact>
      </dl>
      <Link className="customer-detail-link" href={reservationsPath + '/' + bookingId}>View Reservation<ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
    <BookingMoney total={totals.total} paid={totals.paid} balance={totals.balance} />
    {cashDue ? <PaymentNotice icon={Banknote} title={labels.cashDue + '.'}>
      Pay {amount} at the resort and give staff your reservation reference.
      {totals.balance !== null && ` Total remaining balance: ${money(totals.balance)}.`}
    </PaymentNotice> : status === 'review' && !proofSubmitted ? <PaymentNotice icon={Clock3} title={labels.review + '.'}>
      {payment.proof && 'We’re checking your proof of payment. '}Your balance will update once the resort confirms your payment.
    </PaymentNotice> : status === 'processing' ? <PaymentNotice icon={Clock3}
      title={testCheckout ? 'Waiting for payment confirmation' : 'Payment processing.'}>
      Your remaining balance will update after PayMongo confirms the payment.
    </PaymentNotice> : verified ? <PaymentNotice icon={CircleCheck}
      title={testCheckout ? label + '.' : totals.balance === BigInt(0) ? labels.fullyPaid + '.' : status === 'paid' ? 'Payment verified.' : label + '.'} verified>
      {totals.balance === null ? 'Contact the resort to check how much you owe.' : totals.balance > BigInt(0) ?
        `You still owe ${money(totals.balance)} for this reservation.` : 'No further payment is needed.'}
    </PaymentNotice> : payment.rejectionReason && status === 'rejected' ? <PaymentNotice icon={AlertCircle} title="Why it wasn’t accepted">
      {payment.rejectionReason}
    </PaymentNotice> : null}
    {wallet && <section className="payment-panel-section">
      <h3>Proof of payment</h3>
      {payment.proof ? <a className="payment-proof-link" href={proofPath(id)} target="_blank" rel="noopener noreferrer">
        <LoadingImage src={proofPath(id)} alt="Uploaded proof of payment" fill unoptimized className="object-contain"
          frameClassName="aspect-[8/5] max-h-[230px] w-full overflow-hidden rounded-field bg-explore" fallback="Proof image unavailable" />
        <span>Open full image <ChevronRight size={15} aria-hidden="true" /></span>
      </a> : <div className="payment-proof-placeholder"><FileImage size={22} aria-hidden="true" />No proof image recorded</div>}
    </section>}
    {status === 'processing' && testCheckout && checkoutEnabled && <CheckoutActions id={id} linked={!!payment.providerCheckoutId} />}
    {retry && <Link className="customer-button customer-primary" href={paymentHref(filters, { pay: bookingId })} scroll={false}>
      {status === 'rejected' && payment.proof && walletEnabled ? 'Send new proof' : 'See payment options'}<ChevronRight size={16} aria-hidden="true" />
    </Link>}
  </PaymentPanel>
}

export function PayBalancePanel({ row, filters, wallet, checkoutEnabled, today }: {
  row: Funds['balances'][number] | undefined; filters: PaymentFilters;
  wallet: { name: string; account: string; label: string } | null; checkoutEnabled: boolean; today: string
}) {
  const plan = row && paymentPlan(row)
  const back = paymentHref(filters)
  const hosted = checkoutEnabled && plan?.reservationId === row?.id
  return <PaymentPanel title="Payment options" back={back}>
    {!row || !plan ? <p className="payment-notice">There’s no payment you can make here right now. Check your balance or contact the resort.</p> :
      row.pending ? <><p className="payment-notice">This reservation already has a payment in progress.</p>
        <Link className="customer-button" href={paymentHref(filters, { payment: String(row.pending.firstId) })} scroll={false}>View Payment Details</Link>
      </> : <>
        <div className="payment-panel-amount"><strong>{pesos(plan.amount)}</strong><span>{paymentTypes[plan.type]}</span></div>
        <p className="reservation-help">Reservation {row.referenceCode} · {money(row.money.balance)} remaining</p>
        {hosted && <HostedCheckoutForm reservation={String(row.id)} />}
        {wallet && <WalletPaymentForm reservation={String(row.id)} amount={decimalAmount(plan.amount)}
          maximum={plan.maximum === undefined ? undefined : decimalAmount(plan.maximum)}
          wallet={wallet} today={today} back={back} />}
        {!hosted && !wallet && <p className="payment-notice">Contact the resort to ask how to pay.</p>}
      </>}
  </PaymentPanel>
}
