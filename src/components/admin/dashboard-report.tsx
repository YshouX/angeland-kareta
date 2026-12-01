import { ArrowUpRight, Calendar, ChevronRight, ClipboardList, LogIn, Wallet } from 'lucide-react'
import Link from 'next/link'
import { basisLabel, dateLabel, rangeLabel, statuses, type Filters, type ReportRange } from '@/lib/admin/report-filters'
import type { DashboardReport } from '@/lib/admin/report'
import { reportMoney } from '@/lib/admin/report-money'
import { bookingChannelLabel } from '@/lib/customer/reservation-options'
import { OriginChart, StatusChart, statusColors, TrendChart } from './report-charts'
import { UnavailableAction } from './unavailable-action'
import { AdminRowAction } from './row-action'
import { bookingDetailsUrl, bookingUrl, dashboardBookingFilters } from '@/app/admin/reservations/booking-filters'

const countLabel = (count: number, item: string) => count + ' ' + item + (count === 1 ? '' : 's')

export function DashboardReportContent({ report, filters, range, today, state, overviewOnly }: {
  report?: DashboardReport | null; filters: Filters; range: ReportRange; today: string; state?: 'loading' | 'error';
  overviewOnly?: boolean;
}) {
  const period = basisLabel(filters.basis) + ' · ' + rangeLabel(range)
  const bookings = dashboardBookingFilters(filters, range)
  const requests = report && report.changes + report.cancellations + report.extensions
  const payments = report?.payments
  const cards = [
    { label: 'Reservations', value: report?.reservations, scope: period, Icon: Calendar },
    { label: 'Arrivals Today', value: report?.arrivals, scope: 'All facilities · Check-ins and recorded completed visits', Icon: LogIn },
    { label: 'Pending Requests', value: requests, scope: report
      ? [countLabel(report.changes, 'change'), countLabel(report.cancellations, 'cancellation'), countLabel(report.extensions, 'extension')].join(' · ')
      : 'All dates · Changes, cancellations and extensions',
      Icon: ClipboardList, amber: true, href: overviewOnly ? undefined : '#admin-needs-attention' },
    { label: 'Payments Received', value: payments ? reportMoney(payments[0]?.currency ?? 'PHP', payments[0]?.amount ?? '0.00') : undefined,
      scope: 'Verified payments for matching reservations · All payment dates', Icon: Wallet, otherCurrencies: payments?.slice(1) },
  ]
  const queue = [
    { label: 'Pending reservations', count: report?.pendingReservations, Icon: Calendar, href: '/admin/reservations' },
    { label: 'Change or cancellation requests', count: report && report.changes + report.cancellations, Icon: ClipboardList, amber: true, href: '/admin/reservation-requests' },
    { label: 'Extension requests', count: report?.extensions, Icon: ClipboardList, amber: true, href: '/admin/reservation-requests' },
    { label: 'Payments awaiting verification', count: report?.pendingPayments, Icon: Wallet, href: '/admin/payment-reviews?status=pending' },
  ]
  const totalCustomers = report?.origins.reduce((sum, origin) => sum + origin.count, 0)
  const empty = (message: string) => <p className="admin-empty">{report ? message : state === 'loading' ? 'Loading reporting data…' : 'Reporting data unavailable.'}</p>
  return <div aria-busy={state === 'loading'} className="admin-report">
    {!report && state !== 'loading' && <p className="admin-report-message" role={state === 'error' ? 'alert' : 'status'}>
      {state === 'error' ? 'Reporting data could not be loaded. Refresh the dashboard to try again.' : 'Reporting data is unavailable.'}
    </p>}
    <div className="admin-stats">{cards.map(({ label, value, scope, Icon, amber, href, otherCurrencies }) => <section className="admin-card admin-stat" key={label}>
      <h3>{href ? <a className="admin-text-action" href={href}>{label}<ChevronRight size={13} /></a> : label}</h3><span className="admin-stat-icon" data-amber={amber}><Icon size={19} /></span>
      <strong>{value ?? <span aria-label={state === 'loading' ? 'Loading' : 'Unavailable'}>—</span>}</strong>
      {otherCurrencies?.map(payment => <p key={payment.currency} className="admin-secondary">{reportMoney(payment.currency, payment.amount)}</p>)}
      <p className="admin-secondary">{scope}</p>
    </section>)}</div>
    {!overviewOnly && <><div className="admin-panels">
      <section className="admin-card admin-panel"><h3>Reservation trend</h3><p className="admin-secondary">{period}</p>
        {report?.reservations ? <TrendChart points={report.trend} basis={basisLabel(filters.basis)} /> : empty('No reservations in this range.')}
      </section>
      <section className="admin-card admin-panel"><h3>Reservations by status</h3><p className="admin-secondary">{period}</p>
        {report ? <StatusChart total={report.reservations} segments={Object.entries(statuses).map(([key, label]) => {
          const status = key as keyof typeof statuses
          return { label, count: report.statuses[status] ?? 0, color: statusColors[status] }
        })} /> : empty('No reservations in this range.')}
      </section>
      <section className="admin-card admin-panel">
        <div className="admin-origin-heading"><h3>Customer Origins</h3>{totalCustomers !== undefined && <strong>{totalCustomers} {totalCustomers === 1 ? 'Customer' : 'Customers'}</strong>}</div>
        <p className="admin-secondary">{rangeLabel(range)} · Unique customers with matching bookings</p>
        {totalCustomers && report ? <OriginChart origins={report.origins} /> : empty('No customer origins in this range.')}
        <div className="admin-panel-footer"><Link className="admin-text-action" href="/admin/analytics?tab=tourists">View Tourist Analytics <ArrowUpRight size={15} /></Link></div>
      </section>
      <section className="admin-card admin-panel" id="admin-needs-attention" tabIndex={-1}><h3>Needs Attention</h3><p className="admin-secondary">Open queue as of {dateLabel(today)}</p>
        <ul className="admin-queue">{queue.map(({ label, count, Icon, amber, href }) => <li key={label}>
          <span className="admin-stat-icon" data-amber={amber}><Icon size={16} /></span>
          <div><span>{label}</span><small>{count === undefined ? (state === 'loading' ? 'Loading…' : 'Queue unavailable') : count + ' awaiting review'}</small></div>
          {href ? <Link className="admin-text-action" href={href} aria-label={'Review ' + label.toLowerCase()}>Review <ChevronRight size={13} /></Link> :
            <UnavailableAction label={'Review ' + label.toLowerCase()} className="admin-text-action">Review <ChevronRight size={13} /></UnavailableAction>}
        </li>)}</ul>
        <p className="admin-secondary admin-queue-scope">All dates · Unfiltered queue</p>
      </section>
    </div>
    <section className="admin-card admin-recent" aria-labelledby="admin-recent-title">
      <div className="admin-recent-heading"><div><h3 id="admin-recent-title">Recent Reservations</h3><p className="admin-secondary">{period}</p></div>
        <Link className="admin-button" href={bookingUrl(bookings)} aria-label="View All Reservations">
          View All <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <div className="admin-table-scroll" role="region" aria-label="Recent reservations table">
        <table role="table"><thead role="rowgroup"><tr role="row">{['Reference','Customer','Facility','Booking date','Visit date','Pax','Status','Action'].map(label =>
          <th key={label} scope="col" role="columnheader" data-field={label === 'Action' ? 'action' : undefined}>{label}</th>)}</tr></thead>
          <tbody role="rowgroup">{report?.recent.length ? report.recent.map(row => <tr key={row.id} role="row">
            <th scope="row" role="rowheader">{row.reference}<span className="block text-xs font-normal text-muted">{bookingChannelLabel(row.channel)}</span></th><td role="cell">{row.customer}</td>
            <td role="cell" data-field="facility">{row.facilities.join(', ') || '—'}</td><td role="cell" data-label="Booked">{dateLabel(row.bookingDate)}</td>
            <td role="cell" data-label="Visit">{rangeLabel({ preset: 'custom', start: row.visitDate, end: row.visitEnd })}</td>
            <td role="cell" data-label="Pax">{row.pax ?? '—'}</td>
            <td role="cell"><span className="admin-status-badge" data-status={row.status}>{statuses[row.status]}</span></td>
            <td role="cell" data-field="action"><AdminRowAction label={'View details for ' + row.reference}
              href={bookingDetailsUrl(bookings, row.id)} prefetch={false} /></td>
          </tr>) : <tr role="row" className="admin-row-empty"><td role="cell" colSpan={8}>{empty('No reservations match these filters.')}</td></tr>}</tbody>
        </table>
      </div>
      <p className="admin-recent-count">{report ? `Showing ${report.recent.length} of ${report.reservations} reservations` : state === 'loading' ? 'Loading reservations…' : 'Reservation count unavailable'}</p>
    </section></>}
  </div>
}
