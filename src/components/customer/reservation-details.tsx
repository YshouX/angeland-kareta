import Link from 'next/link'
import { ArrowLeft, ArrowRight, Banknote, CalendarDays, CalendarPlus, Check, ClipboardList, Clock, Info,
  LogIn, LogOut, Moon, ReceiptText, Sun, Users, Wallet } from 'lucide-react'
import { visitType } from '@/lib/customer/facility-options'
import { paymentProgressPercent, pesos } from '@/lib/customer/balance'
import { dateText, dateTimeText, normalizeRate, requestEligibility, requestLabels, reservationHref, reservationStatusLabel, timeText,
  visitLabel, type RequestType, type ReservationFilters } from '@/lib/customer/reservation-options'
import { reservationRequestPolicy } from '@/lib/customer/reservation-policy'
import { replacementOptions, requestFormBooking } from '@/lib/customer/reservation-form-data'
import { recordedMoney } from '@/lib/customer/reservation-payment'
import { customerPaymentLabels as labels, customerTransactionLabel, emptyPaymentFilters, methodLabel, paymentHref } from '@/lib/customer/payment-options'
import { loadReplacementFacilities, type loadReservation } from '@/lib/customer/reservations'
import { FacilityPhoto } from './facility-photo'
import { StatusBadge } from './status-badge'
import { ReservationRequestForm } from './reservation-request-form'

type Details = NonNullable<Awaited<ReturnType<typeof loadReservation>>>
const money = (value: bigint | null) => value === null ? 'Unavailable' : pesos(value)

function PaymentProgress({ total, paid, downPayment }: Details['payment']) {
  const percent = paymentProgressPercent(total, paid)
  const deposit = paymentProgressPercent(total, downPayment)
  if (percent === null) return <p className="reservation-help mt-3">Payment progress unavailable.</p>

  return <div className="reservation-progress">
    <div><span>{percent}% paid</span>
      {downPayment !== null && <span>Down payment {money(downPayment)}</span>}
    </div>
    <div className="reservation-progress-track">
      <progress aria-label="Payment progress" max={100} value={percent}
        aria-describedby={deposit !== null && deposit > 0 ? 'reservation-deposit-marker' : undefined} />
      {deposit !== null && deposit > 0 && <>
        <span className="reservation-progress-marker" aria-hidden="true" style={{ left: `${deposit}%` }} />
        <span id="reservation-deposit-marker" className="sr-only">Required down payment at {deposit}% of total charges.</span>
      </>}
    </div>
  </div>
}

function Charges({ row, payment }: Pick<Details, 'row' | 'payment'>) {
  const payments = [...row.payments, ...row.extensions.flatMap(extension => extension.payments)]
    .sort((a, b) => +(b.paymentDate ?? b.createdAt) - +(a.paymentDate ?? a.createdAt))
    .map(record => ({ record, label: customerTransactionLabel(record, !!record.proof) }))
  const cashDue = payments.some(({ label }) => label === labels.cashDue)
  const underReview = payments.some(({ label }) => label === labels.review)
  const status = payment.status === 'Paid in Full' ? labels.fullyPaid :
    payment.status === 'Payment Pending Review' ? (cashDue ? labels.cashDue : labels.review) :
    payment.status === 'Balance Due' ? labels.partiallyPaid :
    payment.status === 'Balance Unavailable' ? 'Balance unavailable' : payment.status
  return <section className="customer-panel reservation-detail-panel reservation-charges" id="payment-details" tabIndex={-1} aria-labelledby="payment-heading">
    <header><h2 id="payment-heading"><Wallet size={20} aria-hidden="true" />Charges &amp; payments</h2><StatusBadge status={status} /></header>
    <dl className="reservation-money-list">
      <div><dt>Facility rental</dt><dd>{money(payment.rentalTotal)}</dd></div>
      {payment.entranceTotal !== null && <div><dt>Entrance fees</dt><dd>{money(payment.entranceTotal)}</dd></div>}
      <div><dt>Add-ons</dt><dd className={payment.extrasTotal === BigInt(0) ? 'text-muted' : undefined}>
        {payment.extrasTotal === BigInt(0) ? 'None recorded' : money(payment.extrasTotal)}</dd></div>
      {row.extensions.length > 0 && <div><dt>Approved extensions</dt><dd>{money(payment.extensionTotal)}</dd></div>}
      <div className="reservation-money-total"><dt>Total reservation amount</dt><dd>{money(payment.total)}</dd></div>
      {payment.downPayment !== null && <div><dt>Required down payment</dt><dd>{money(payment.downPayment)}</dd></div>}
      <div><dt>{labels.confirmedTotal}</dt><dd>{money(payment.paid)}</dd></div>
      <div className="reservation-money-balance"><dt>{labels.remaining}</dt><dd>{money(payment.balance)}</dd></div>
    </dl>
    <PaymentProgress {...payment} />
    <div className="reservation-detail-notes">
      {payment.entranceTotal === null && <p><Info size={15} aria-hidden="true" />Entrance fees are separate for this reservation.</p>}
      {payment.balance === null && <p><Info size={15} aria-hidden="true" />Contact the resort to check how much you owe.</p>}
      {cashDue && <p><Banknote size={15} aria-hidden="true" />Pay the cash amount at the resort. Give staff your reservation reference.</p>}
      {underReview && <p><Clock size={15} aria-hidden="true" />Your balance will update once the resort confirms your payment.</p>}
      {payment.processing && <p><Clock size={15} aria-hidden="true" />PayMongo confirmation updates your balance once the payment is successful.</p>}
    </div>
    <div className="reservation-payment-records">
      <header><h3>Payment records</h3>
        <Link className="customer-detail-link" href={paymentHref({ ...emptyPaymentFilters, reservation: String(row.id) })}>
          View Payment History <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </header>
      {!payments.length ? <p className="reservation-help">No payments recorded yet.</p> : <ul className="reservation-payment-list">
        {payments.map(({ record, label }) => {
          const date = record.paymentDate ?? record.createdAt
          const href = paymentHref(undefined, { payment: String(record.id) })
          const Icon = record.paymentMethod === 'cash' ? Banknote : ReceiptText
          return <li key={record.id.toString()}>
            <span className="reservation-payment-icon"><Icon size={18} aria-hidden="true" /></span>
            <div className="reservation-payment-description"><strong>{recordedMoney(record.amount, record.currency)}</strong>
              <p>{methodLabel(record)} · {record.paymentDate ? 'Payment date' :
                record.proof || record.paymentStatus === 'pending' ? 'Submitted on' : 'Recorded on'} <time dateTime={date.toISOString()}>{dateText(date)}</time></p>
              {record.referenceNumber && <p>Ref. {record.referenceNumber}</p>}
            </div>
            <div className="reservation-payment-record-actions">
              <StatusBadge status={label} />
              <Link className="customer-detail-link" href={href}>View payment <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </li>
        })}
      </ul>}
    </div>
  </section>
}

function Timeline({ row, status }: { row: Details['row']; status: string }) {
  const entries: { label: string; date: Date | null; reason?: string | null }[] = [
    { label: 'Reservation submitted', date: row.createdAt },
    ...row.statusHistory.map(event => ({ label: reservationStatusLabel(event.newStatus), date: event.changedAt,
      reason: event.newStatus === 'rejected' ? event.changeReason : null })),
    ...[
      { label: 'Confirmed', date: row.confirmedAt },
      { label: 'Checked In', date: row.checkedInAt },
      { label: 'Completed', date: row.checkedOutAt },
      { label: 'Cancelled', date: row.cancelledAt },
    ].filter(event => !row.statusHistory.some(status => reservationStatusLabel(status.newStatus) === event.label)),
    ...row.changeRequests.filter(request => request.requestStatus === 'approved' && request.requestType === 'change')
      .map(request => ({ label: 'Change approved', date: request.reviewedAt })),
    ...row.extensions.map(extension => ({ label: 'Extension approved', date: extension.approvedAt })),
  ]
  const events = entries.flatMap(event => event.date ? [{ ...event, date: event.date }] : []).sort((a, b) => +b.date - +a.date)
  return <section className="customer-panel reservation-detail-panel" aria-labelledby="timeline-heading">
    <header><h2 id="timeline-heading"><ClipboardList size={20} aria-hidden="true" />Reservation history</h2></header>
    <ol className="reservation-timeline">
      <li>
        <span className="reservation-timeline-current" data-pending={row.reservationStatus === 'pending'} aria-hidden="true" />
        <div><strong>Current status: {status}</strong>
          {row.reservationStatus === 'pending' && <p>Awaiting reservation approval</p>}
        </div>
      </li>
      {events.map((event, index) => <li key={event.label + index}>
        <span className="reservation-timeline-event"><Check size={13} aria-hidden="true" /></span>
        <div><strong>{event.label}</strong><time dateTime={event.date.toISOString()}>{dateTimeText(event.date)}</time>
          {event.reason && <p>{event.reason}</p>}
        </div>
      </li>)}
    </ol>
  </section>
}

function Overview({ details, status }: { details: Details; status: string }) {
  const { row, photos } = details
  const VisitIcon = details.visitType === 'overnight' ? Moon : details.visitType === 'day_tour' ? Sun : CalendarDays

  return <section className="customer-panel reservation-detail-panel" aria-labelledby="reservation-reference">
    <header><h2 id="reservation-reference"><ClipboardList size={22} aria-hidden="true" />{row.referenceCode}</h2>
      <StatusBadge status={status} prefix="Reservation · " /></header>
    <dl className="reservation-facts">
      <div><dt><CalendarDays size={16} aria-hidden="true" />Booked on</dt>
        <dd><time dateTime={row.createdAt.toISOString()}>{dateText(row.createdAt)}</time></dd></div>
      <div><dt><VisitIcon size={16} aria-hidden="true" />Visit type</dt><dd>{visitLabel(details.visitType)}</dd></div>
      <div><dt><Users size={16} aria-hidden="true" />Pax</dt><dd>{row.guestCount ?? 'Recorded at check-in'}</dd></div>
    </dl>
    <div className="reservation-visit-schedule" role="group" aria-label="Visit schedule"><dl>
      {([
        ['Check-in', LogIn, row.bookedStartAt],
        ['Check-out', LogOut, row.bookedEndAt],
      ] as const).map(([label, Icon, date]) => <div key={label}>
        <dt><Icon size={16} aria-hidden="true" />{label}</dt>
        <dd><time dateTime={date.toISOString()}><strong>{dateText(date)}</strong><small>{timeText(date)}</small></time></dd>
      </div>)}
    </dl><ArrowRight className="reservation-schedule-arrow" size={19} aria-hidden="true" /></div>
    <div className="reservation-reserved-facility">
      <h3>{row.items.length > 1 ? 'Reserved facilities' : 'Reserved facility'}</h3>
      {row.items.length ? <ul className="reservation-detail-facilities">{row.items.map(item => {
        const photo = photos.get(item.facility.id.toString())?.[0] ?? null
        const rate = normalizeRate(item.rateUnit)
        const type = visitType(rate)
        const rateLabel = type ? visitLabel(type) : rate === 'add_on' ? 'Add-on' : item.rateUnit.replace(/_/g, ' ')
        const unit = rate === 'overnight' ? 'per night' : rate === 'day_tour' ? 'per Day Tour' : ''
        const RateIcon = rate === 'overnight' ? Moon : rate === 'day_tour' ? Sun : CalendarDays
        return <li key={item.id.toString()}>
          <FacilityPhoto photo={photo} className="facility-photo reservation-facility-photo" fit="cover" sizes="64px" hideLabel />
          <div className="reservation-facility-name"><strong>{item.facility.name}</strong>
            <small><RateIcon size={14} aria-hidden="true" />{rateLabel}</small></div>
          <div className="reservation-item-price"><strong>{recordedMoney(item.unitRateAtBooking, item.currency)}</strong>
            {unit && <small>{unit}</small>}</div>
        </li>
      })}</ul> : <p className="reservation-help">No facility items were recorded.</p>}
    </div>
  </section>
}

export async function ReservationDetails({ details, filters }: { details: Details; filters: ReservationFilters }) {
  const { row, pending, rebooked } = details
  const now = new Date()
  const policy = reservationRequestPolicy()
  const actions = (Object.keys(requestLabels) as RequestType[]).map(kind => ({ kind, message: requestEligibility(row, kind, now, pending, rebooked, policy) }))
  const showExplanation = actions.some(action => !action.message) || ['pending', 'confirmed', 'checked_in'].includes(row.reservationStatus)
  const priced = details.payment.downPayment !== null
  const eligibleToSwap = !priced && row.reservationStatus === 'pending' && actions.some(action => action.kind === 'change' && !action.message)
  const replacements = eligibleToSwap ? await loadReplacementFacilities() : []
  const items = replacementOptions(row.items, replacements)
  const booking = requestFormBooking(row, priced, now, policy)
  return <div className="reservation-module reservation-detail">
    <nav className="reservation-detail-top" aria-label="Reservation details navigation">
      <Link href={reservationHref(filters)} className="customer-detail-link"><ArrowLeft size={17} aria-hidden="true" />{filters.tab === 'requests' ? 'Back to Requests' : 'Back to Reservations'}</Link>
      <Link href="#payment-details" className="customer-button reservation-payment-link" aria-label="View Payment Details" title="View Payment Details">
        <Wallet size={18} aria-hidden="true" /><span>View Payment Details</span>
      </Link>
    </nav>
    <div className="reservation-detail-grid">
      <div className="reservation-detail-stack">
        <Overview details={details} status={booking.status} />
        <section className="customer-panel reservation-detail-panel reservation-actions" aria-labelledby="reservation-actions-heading">
          <header><h2 id="reservation-actions-heading">Manage this reservation</h2></header>
          {pending.length > 0 && <p className="reservation-help">Requests awaiting review <Link className="customer-detail-link" href={reservationHref({ ...filters, tab: 'requests', page: 1, q: '', status: '', visit: '', from: '', to: '' })}>View Requests</Link></p>}
          <div className="reservation-actions-buttons">{actions.filter(action => !action.message).map(({ kind }) =>
            <ReservationRequestForm key={kind} booking={booking} items={kind === 'change' ? items : undefined} kind={kind} />)}</div>
          {showExplanation ? <ul className="reservation-detail-notes">{actions.filter(action => action.message).map(({ kind, message }) => {
            const Icon = kind === 'extension' ? CalendarPlus : Info
            return <li key={kind}><Icon size={16} aria-hidden="true" />
              <span><strong>Request {requestLabels[kind]}</strong> · {message}</span>
            </li>
          })}</ul> : <p className="reservation-help">This reservation has concluded.</p>}
        </section>
      </div>
      <div className="reservation-detail-stack"><Charges row={row} payment={details.payment} /><Timeline row={row} status={booking.status} /></div>
    </div>
  </div>
}
