import Link from 'next/link'
import { ArrowRight, Banknote, CalendarClock, CalendarDays, CalendarPlus, CalendarX, ChevronRight, Clock3, Info, LogIn, LogOut, Moon, Sun, Users, Wallet } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { loadCustomerDashboard } from '@/lib/customer/dashboard'
import { emptyFilters, reservationHref } from '@/lib/customer/reservation-options'
import { customerPaymentLabels as labels } from '@/lib/customer/payment-options'
import { Details } from './details'
import { FacilityPhoto } from './facility-photo'
import { StatusBadge } from './status-badge'

type Data = Awaited<ReturnType<typeof loadCustomerDashboard>>
type Visit = Data['recent'][number]
type Payment = Data['payments'][number]
type Request = Data['pending'][number]

function scheduleEntries(visit: Visit) {
  return [
    { label: 'Arrival', day: visit.startDay, time: visit.startTime, Icon: LogIn },
    { label: 'Departure', day: visit.endDay, time: visit.endTime, Icon: LogOut },
  ]
}

function Schedule({ visit }: { visit: Visit }) {
  return (
    <dl className="customer-schedule customer-next-schedule">
      {scheduleEntries(visit).map(({ label, day, time, Icon }) => (
        <div key={label}>
          <dt><Icon className="customer-next-schedule-icon" aria-hidden="true" />{label}</dt>
          <dd><span className="customer-schedule-full">{day}<small>{time}</small></span></dd>
        </div>
      ))}
    </dl>
  )
}

function VisitDetail({ visit, label = 'View Details', primary }: { visit: Visit; label?: string; primary?: boolean }) {
  const VisitIcon = visit.type === 'Overnight' ? Moon : visit.type === 'Day Tour' ? Sun : CalendarDays
  return <Details label={label} title={'Reservation ' + visit.reference} identity={visit.reference}
    className={primary ? 'customer-button customer-primary' : undefined} contentClassName="customer-visit-preview">
    <div>
      <p className="customer-preview-facility">{visit.facility}</p>
      <div className="customer-preview-meta">
        <span><VisitIcon size={16} aria-hidden="true" />{visit.type}</span>
        {visit.pax !== null && <span><Users size={16} aria-hidden="true" />{visit.pax} Pax</span>}
        <StatusBadge status={visit.status} prefix="Booking: " />
      </div>
    </div>
    <div className="customer-preview-schedule">
      {scheduleEntries(visit).map(({ label, day, time, Icon }) => <dl key={label}>
        <dt><Icon size={16} aria-hidden="true" />{label}</dt><dd><strong>{day}</strong><span>{time}</span></dd>
      </dl>)}
      <ArrowRight className="customer-preview-arrow" size={18} aria-hidden="true" />
    </div>
  </Details>
}

function PaymentDetail({ payment }: { payment: Payment }) {
  return <Details label="View Details" title="Payment details" identity={payment.reference === '—' ? payment.reservation : payment.reference}>
    <dl className="grid grid-cols-2 gap-3"><div><dt>Payment ref.</dt><dd>{payment.reference}</dd></div><div><dt>Reservation</dt><dd>{payment.reservation}</dd></div>
      <div><dt>{payment.dateLabel}</dt><dd>{payment.date}</dd></div><div><dt>Method</dt><dd>{payment.method}</dd></div>
      <div><dt>Amount</dt><dd>{payment.amount}</dd></div><div><dt>Status</dt><dd><StatusBadge status={payment.status} /></dd></div></dl>
  </Details>
}

const requestIcons = { change: CalendarClock, extension: CalendarPlus, cancellation: CalendarX }
const requestNote = 'Your current booking remains unchanged until the request is approved.'
const requestsUrl = reservationHref({ ...emptyFilters, tab: 'requests' })

function RequestSchedule({ request }: { request: Request }) {
  const { arrival, departure, hours, pax, facility, kind } = request
  const sameDay = arrival && departure && arrival.day === departure.day
  if (kind === 'cancellation') return <p className="customer-request-cancellation">Requested cancellation for {request.visit.dates}</p>
  return <div className="customer-request-summary">
    <div className="customer-request-period">
      <p>Current visit</p><strong>{request.visit.dates}</strong>
    </div>
    <div className="customer-request-connector" aria-hidden="true"><span><ArrowRight size={15} /></span></div>
    <div className="customer-request-period customer-request-proposal">
      <p>{kind === 'extension' ? 'Proposed departure' : 'Requested change'}</p>
      {sameDay ? <div><strong>{arrival.day}</strong><small>{arrival.time} – {departure.time}</small></div> : <>
        {arrival && <div><small>Arrival</small><strong>{arrival.day}</strong><small>{arrival.time}</small></div>}
        {departure && <div>
          {kind !== 'extension' && <small>Departure</small>}
          <strong>{departure.day}</strong><small>{departure.time}</small>
        </div>}
      </>}
      {hours && <b>+{hours} {hours === '1' ? 'hour' : 'hours'}</b>}
      {pax !== null && <small>{pax} Pax</small>}
      {facility && <small>Replacement facility · {facility}</small>}
    </div>
  </div>
}

function RequestContent({ request }: { request: Request }) {
  return <>
    <p className="customer-secondary">{request.visit.reference} · {request.visit.facility}</p>
    <RequestSchedule request={request} />
    {request.reason && <p className="customer-request-reason"><strong>Reason for request</strong><br />{request.reason}</p>}
    <p>{requestNote}</p>
    <Link href={reservationHref({ ...emptyFilters, tab: 'requests' }, request.visit.id)} className="customer-button justify-self-start">
      View Reservation<ChevronRight size={15} aria-hidden="true" />
    </Link>
  </>
}

function RequestDetail({ request }: { request: Request }) {
  return <Details label="View Request" title={request.title} identity={request.visit.reference} className="customer-button">
    <RequestContent request={request} />
  </Details>
}

function ReservationCard({ visit }: { visit: Visit }) {
  return <article className="customer-record"><div className="customer-record-top"><h3>{visit.facility}</h3><StatusBadge status={visit.status} /></div>
    <p className="customer-secondary">{visit.reference} · {visit.dates}</p>
    <div className="customer-record-bottom"><span>{visit.pax !== null && visit.pax + ' Pax · '}{visit.type}</span><VisitDetail visit={visit} /></div>
  </article>
}

function PaymentCard({ payment }: { payment: Payment }) {
  return <article className="customer-record">
    <div className="customer-record-top customer-payment-summary"><strong className="customer-payment-amount">{payment.amount}</strong><StatusBadge status={payment.status} /></div>
    <h3>{payment.reference === '—' ? payment.reservation : payment.reference + ' · ' + payment.reservation}</h3>
    <p className="customer-secondary">{payment.method} · {payment.date}</p><div className="customer-record-bottom customer-payment-action"><PaymentDetail payment={payment} /></div>
  </article>
}

function RecentReservations({ rows }: { rows: Data['recent'] }) {
  return <section className="customer-panel customer-list customer-reservations">
    <div className="customer-list-heading"><h2>Recent Reservations</h2>
      <Link href="/customer/reservations" className="customer-detail-link customer-view-desktop">View All<ChevronRight size={15} /></Link>
      {rows.length ? <Details label="View All" title="Recent Reservations" className="customer-detail-link customer-view-compact">
        {rows.map(row => <ReservationCard key={row.id} visit={row} />)}
        <Link href="/customer/reservations" className="customer-detail-link">Reservations<ChevronRight size={15} /></Link>
      </Details> : <Link href="/customer/reservations" className="customer-detail-link customer-view-compact">View All<ChevronRight size={15} /></Link>}
    </div>
    {!rows.length ? <p className="customer-list-empty">Your latest reservations will appear here.</p> : <>
      <div className="customer-table"><table>
        <thead><tr>{['Facility','Reference','Visit date','Pax','Status','Action'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>{row.facility}<small>{row.type}</small></td><td><strong>{row.reference}</strong></td>
          <td>{row.dates}</td><td className="customer-table-fit">{row.pax ?? '—'}</td>
          <td className="customer-table-fit"><StatusBadge status={row.status} /></td><td className="customer-table-fit"><VisitDetail visit={row} /></td></tr>)}</tbody>
      </table></div>
      <div className="customer-mobile-records">{rows.map(row => <ReservationCard key={row.id} visit={row} />)}</div>
    </>}
  </section>
}

function RecentPayments({ rows }: { rows: Data['payments'] }) {
  return <section className="customer-panel customer-list customer-payments">
    <div className="customer-list-heading"><h2>Recent Payments</h2>
      <Link href="/customer/payments" className="customer-detail-link customer-view-desktop">View All<ChevronRight size={15} /></Link>
      {rows.length ? <Details label="View All" title="Recent Payments" className="customer-detail-link customer-view-compact">
        {rows.map(row => <PaymentCard key={row.id} payment={row} />)}
        <Link href="/customer/payments" className="customer-detail-link">Payment History<ChevronRight size={15} /></Link>
      </Details> : <Link href="/customer/payments" className="customer-detail-link customer-view-compact">View All<ChevronRight size={15} /></Link>}
    </div>
    {!rows.length ? <p className="customer-list-empty">Your latest payments will appear here.</p> : <>
      <div className="customer-table"><table><thead><tr>{['Payment ref.','Reservation','Payment or submission date','Method','Amount','Status','Action'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.reference}</strong></td><td>{row.reservation}</td>
          <td>{row.date}</td><td>{row.method}</td><td className="customer-table-fit"><b>{row.amount}</b></td>
          <td className="customer-table-fit"><StatusBadge status={row.status} /></td><td className="customer-table-fit"><PaymentDetail payment={row} /></td></tr>)}</tbody>
      </table><p className="customer-table-count">Showing {rows.length} most recent {rows.length === 1 ? 'transaction' : 'transactions'}</p></div>
      <div className="customer-mobile-records">{rows.map(row => <PaymentCard key={row.id} payment={row} />)}</div>
    </>}
  </section>
}

function NextVisit({ next, photo }: Pick<Data, 'next' | 'photo'>) {
  return (
    <section className="customer-panel customer-next" aria-labelledby="customer-next-title">
      {next && (
        <div className="customer-next-media">
          <FacilityPhoto photo={photo} className="facility-photo" fit="cover" eager
            sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1023px) 32vw, (max-width: 1599px) 24vw, 380px" />
          {next.pax !== null && <span className="customer-next-pax"><Users size={20} aria-hidden="true" />{next.pax} Pax</span>}
        </div>
      )}
      <div className="customer-next-info">
        <div className="customer-panel-heading">
          <h2 id="customer-next-title">Next Visit</h2>
          {next && <StatusBadge status={next.status} />}
        </div>
        {next ? (
          <>
            <div>
              <h3>{next.facility}</h3>
              <p className="customer-secondary">{next.reference} · {next.type}</p>
            </div>
            <Schedule visit={next} />
          </>
        ) : <p className="customer-secondary">You have no upcoming confirmed visits.</p>}
        <div className="customer-next-actions">
          {next && <VisitDetail visit={next} label="View Reservation" primary />}
          <Link href="/customer/facilities" className={next ? 'customer-button' : 'customer-button customer-primary'}>
            Book a Visit<ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

function OutstandingBalance({ balance }: Pick<Data, 'balance'>) {
  return <section className="customer-panel customer-balance" aria-labelledby="customer-balance-title">
    <h2 id="customer-balance-title"><Wallet size={18} aria-hidden="true" />{labels.remaining}</h2>
    {!balance ? <p className="customer-secondary">No remaining balance.</p> : <>
      <p className={balance.amount === null ? 'customer-balance-unavailable' : 'customer-total'}>{balance.amount ?? 'Balance unavailable'}</p>
      <p className="customer-balance-reference"><strong>{balance.reservation.facility}</strong>
        <span>{balance.reservation.reference}</span></p>
      {balance.amount === null && <p className="customer-secondary">Contact the resort to check how much you owe.</p>}
      {balance.verified && <p className="customer-secondary">{labels.confirmedTotal}: {balance.verified}</p>}
      {(balance.cash || balance.proof || balance.manual || balance.processing) && <ul className="customer-balance-notices">
        {balance.cash && <li><Banknote size={16} aria-hidden="true" />{labels.cashDue}</li>}
        {(balance.proof || balance.manual) && <li><Clock3 size={16} aria-hidden="true" />{labels.review}</li>}
        {balance.processing && <li><Clock3 size={16} aria-hidden="true" />PayMongo payment processing</li>}
      </ul>}
      <Link href={reservationHref(emptyFilters, balance.reservation.id) + '#payment-details'} className="customer-button">
        View Payment Details<ChevronRight size={16} aria-hidden="true" />
      </Link>
    </>}
  </section>
}

function PendingRequests({ pending }: Pick<Data, 'pending'>) {
  const [request, ...others] = pending
  const Icon = request ? requestIcons[request.kind] : CalendarClock
  return <section className="customer-panel customer-requests" aria-labelledby="customer-requests-title">
    <h2 id="customer-requests-title">Pending Requests</h2>
    {!request ? <p className="customer-secondary">You have no requests awaiting review.</p> : <>
      <div className="customer-request-heading">
        <span className="customer-request-icon"><Icon size={20} aria-hidden="true" /></span>
        <div><h3>{request.title}</h3><p className="customer-secondary">{request.visit.reference} · {request.visit.facility}</p></div>
        <StatusBadge status="Pending Review" icon={Clock3} />
      </div>
      <RequestSchedule request={request} />
      <p className="customer-request-note"><Info size={16} aria-hidden="true" />{requestNote}</p>
      <div className="customer-request-actions"><RequestDetail request={request} />
        {others.length > 0 && <Details label="More requests" title="Other pending requests" className="customer-detail-link">
          {others.map(row => <article className="customer-record grid gap-2" key={row.id}><h3>{row.title}</h3>
            <RequestContent request={row} />
          </article>)}
          <Link href={requestsUrl} className="customer-detail-link justify-self-start">All Requests<ChevronRight size={15} aria-hidden="true" /></Link>
        </Details>}
      </div>
    </>}
  </section>
}

export function Dashboard({ data }: { data: Data }) {
  return <div className="customer-dashboard">
    <NextVisit next={data.next} photo={data.photo} />
    <OutstandingBalance balance={data.balance} />
    <RecentReservations rows={data.recent} />
    <PendingRequests pending={data.pending} />
    <RecentPayments rows={data.payments} />
  </div>
}

export function DashboardSkeleton() {
  return <div className="customer-dashboard" role="status" aria-label="Loading your dashboard">
    <div className="customer-panel customer-next" aria-hidden="true">
      <div className="customer-next-media">
        <Skeleton className="absolute inset-0 rounded-none" />
        <Skeleton className="customer-next-pax h-9 w-20" />
      </div>
      <div className="customer-next-info">
        <div className="customer-panel-heading"><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-20" /></div>
        <div className="grid gap-2"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-4 w-2/3" /></div>
        <div className="customer-next-schedule">
          {[0, 1].map(index => (
            <div key={index}>
              <Skeleton className="customer-next-schedule-icon" />
              <Skeleton className="h-3 w-14 max-w-full" />
              <div className="grid gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-12 max-w-full" /></div>
            </div>
          ))}
        </div>
        <div className="customer-next-actions">
          <Skeleton className="h-11 w-40 max-w-full" />
          <Skeleton className="h-11 w-32 max-w-full" />
        </div>
      </div>
    </div>
    <div className="customer-panel customer-balance" aria-hidden="true">
      <Skeleton className="h-6 w-44 max-w-full" /><Skeleton className="h-10 w-36 max-w-full" />
      <Skeleton className="h-4 w-60 max-w-full" /><Skeleton className="h-11 w-40 max-w-full" />
    </div>
    <div className="customer-panel customer-reservations customer-skeleton" aria-hidden="true"><span /><span /><span /></div>
    <div className="customer-panel customer-requests" aria-hidden="true">
      <Skeleton className="h-6 w-40 max-w-full" /><Skeleton className="h-10 w-60 max-w-full" />
      <div className="customer-request-summary"><Skeleton className="h-16" /><Skeleton className="m-auto size-8 rounded-full" /><Skeleton className="h-16" /></div>
      <Skeleton className="h-4 w-52 max-w-full" /><Skeleton className="h-11 w-32 max-w-full" />
    </div>
    <div className="customer-panel customer-payments customer-skeleton" aria-hidden="true"><span /><span /><span /></div>
  </div>
}
