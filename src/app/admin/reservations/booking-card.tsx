import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowRight, CalendarCheck, CalendarDays, CircleCheck, Globe, House, LogIn, LogOut, Mail,
  MapPin, Phone, ReceiptText, TriangleAlert, UserRound, UsersRound, Wallet, type LucideIcon,
} from 'lucide-react'
import type { loadAdminBookings } from '@/lib/admin/reservation-booking'
import { walkInCheckInOpen } from '@/lib/admin/reservation-booking'
import { pesos } from '@/lib/customer/balance'
import { bookingChannelLabel, dateTimeText, recordedVisitType, reservationStatusLabel, visitLabel } from '@/lib/customer/reservation-options'
import type { BookingFilters } from './booking-filters'
import { DecisionForm, WalkInCheckIn } from './decision-form'

export type Booking = Awaited<ReturnType<typeof loadAdminBookings>>['bookings'][number]
const heading = 'flex items-center gap-2 text-xs font-medium tracking-wide text-muted uppercase'
const section = 'border-t border-line px-4 py-4 sm:px-5'

function Detail({ label, Icon, value, children }: { label: string; Icon: LucideIcon; value: string; children: ReactNode }) {
  return <div className="min-w-0 bg-field px-4 py-4 sm:px-5">
    <dt className={heading}><Icon size={15} aria-hidden="true" />{label}</dt>
    <dd className="mt-2 space-y-2 wrap-anywhere text-sm">
      <p className="font-semibold text-ink">{value}</p>
      {children}
    </dd>
  </div>
}

function DetailLine({ Icon, children }: { Icon: LucideIcon; children: ReactNode }) {
  return <p className="flex min-w-0 items-start gap-2 text-[13px] text-muted">
    <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="min-w-0">{children}</span>
  </p>
}

function VisitTime({ label, Icon, date }: { label: string; Icon: LucideIcon; date: Date }) {
  return <div className="min-w-0">
    <dt className="flex items-center gap-2 text-[13px] text-muted"><Icon size={16} aria-hidden="true" />{label}</dt>
    <dd className="pl-6 font-semibold text-ink"><time dateTime={date.toISOString()}>{dateTimeText(date)}</time></dd>
  </div>
}

export type BookingCardPermissions = { canDecide: boolean; canReviewPayments: boolean }

export function BookingStatus({ status }: { status: string }) {
  return <span className="admin-status-badge admin-booking-status shrink-0" data-status={status}>
    {reservationStatusLabel(status)}
  </span>
}

export function BookingCard({ booking: { row, money, readiness }, filters, canDecide, canReviewPayments, details = false }: BookingCardPermissions & {
  booking: Booking; filters: BookingFilters; details?: boolean
}) {
  const id = String(row.id)
  const cardId = `booking-${details ? 'detail-' : ''}${id}`
  const customer = `${row.customer.firstName} ${row.customer.lastName}`
  const channel = bookingChannelLabel(row.bookingChannel)
  const category = row.touristCategory?.categoryName
  const originSource = !category || (channel === 'Walk-in' && category === 'Walk-in visitor') ? channel
    : channel === 'Online' && category.toLowerCase() === 'online visitor' ? category : channel + ' · ' + category
  const visit = visitLabel(recordedVisitType(row.items.map(item => item.rateUnit), row.bookedStartAt, row.bookedEndAt))
  const conflicts = readiness?.conflicts ?? []
  const period = `${dateTimeText(row.bookedStartAt)} to ${dateTimeText(row.bookedEndAt)}`
  const summary = [
    { label: 'Required down payment', value: money.downPayment },
    { label: 'Verified payment', value: money.paid, verified: money.paid !== null && money.paid > BigInt(0) },
    { label: 'Outstanding balance', value: money.balance },
  ]

  return <article aria-labelledby={cardId} className="admin-card @container min-w-0 shadow-sm">
    <header className="flex min-w-0 items-start justify-between gap-2 px-4 py-4 sm:items-center sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-field bg-sage text-forest"><CalendarCheck size={17} aria-hidden="true" /></span>
        <div className="min-w-0 wrap-anywhere">
          <h3 id={cardId} className="text-base leading-tight font-bold text-ink">{row.referenceCode}</h3>
          <p className="mt-1 text-xs text-muted">{channel} reservation</p>
        </div>
      </div>
      <BookingStatus status={row.reservationStatus} />
    </header>
    <dl className="grid gap-px border-t border-line bg-line @min-[34rem]:grid-cols-2 @min-[46rem]:grid-cols-3 @min-[34rem]:[&>div:last-child]:col-span-2 @min-[46rem]:[&>div:last-child]:col-span-1">
      <Detail label="Customer" Icon={UserRound} value={customer}>
        {row.customer.user?.email && <DetailLine Icon={Mail}>{row.customer.user.email}</DetailLine>}
        {row.customer.contactNumber && <DetailLine Icon={Phone}>{row.customer.contactNumber}</DetailLine>}
      </Detail>
      <Detail label="Origin" Icon={MapPin} value={`${row.originLocation.cityMunicipality}, ${row.originLocation.province}`}>
        <DetailLine Icon={Globe}>{originSource}</DetailLine>
      </Detail>
      <Detail label="Facility" Icon={House} value={row.items.map(item => item.facility.name).join(', ') || 'Unavailable'}>
        <DetailLine Icon={UsersRound}>{row.guestCount === null ? 'Pax recorded at check-in' : row.guestCount + ' Pax'}</DetailLine>
      </Detail>
    </dl>
    <section className={section}>
      <h4 className={heading}><CalendarDays size={16} aria-hidden="true" />Visit schedule · {visit}</h4>
      <div className="relative mt-3">
        <dl className="grid gap-3 text-sm @min-[32rem]:grid-cols-2 @min-[32rem]:gap-10">
          <VisitTime label="Arrival" Icon={LogIn} date={row.bookedStartAt} />
          <VisitTime label="Departure" Icon={LogOut} date={row.bookedEndAt} />
        </dl>
        <ArrowRight size={16} className="absolute top-1/2 left-1/2 hidden -translate-1/2 text-muted @min-[32rem]:block" aria-hidden="true" />
      </div>
    </section>
    <section className={section}>
      <h4 className={heading}><Wallet size={16} aria-hidden="true" />Payment summary</h4>
      <dl className="mt-3 grid min-w-0 gap-2 @min-[32rem]:grid-cols-3 @min-[32rem]:gap-3">
        {summary.map(({ label, value, verified }) => <div key={label} className="min-w-0 rounded-panel border border-line px-3 py-2.5 wrap-anywhere">
          <dt className={`flex items-center gap-1.5 text-xs ${verified ? 'text-forest' : 'text-muted'}`}>
            {verified && <CircleCheck size={14} className="shrink-0" aria-hidden="true" />}{label}
          </dt>
          <dd className="mt-1 text-lg leading-tight font-bold text-forest">{value === null ? 'Unavailable' : pesos(value)}</dd>
        </div>)}
      </dl>
      {canReviewPayments && (readiness || row.payments.length > 0) && <Link className="admin-text-action mt-2 min-h-11 w-fit gap-2"
        href={'/admin/payment-reviews?q=' + encodeURIComponent(row.referenceCode)}>
        <ReceiptText size={16} aria-hidden="true" />Review payments
      </Link>}
      {conflicts.length > 0 && <aside id={`${cardId}-conflict`}
        className="mt-2 flex gap-2.5 rounded-panel border border-[color-mix(in_srgb,var(--status-amber-ink)_30%,var(--color-line))] bg-[var(--status-amber-bg)] p-3.5 text-[var(--status-amber-ink)]">
        <TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 wrap-anywhere">
          <h4 className="text-sm font-bold">Cannot be confirmed: schedule conflict</h4>
          <p className="mt-1 text-[13px]">An existing stay for {conflicts.join(', ')} overlaps the requested visit from {period}.</p>
        </div>
      </aside>}
      {row.statusHistory[0]?.changeReason && <p className="mt-2 rounded-field bg-[var(--status-red-bg)] p-3 wrap-anywhere text-sm text-[var(--status-red-ink)]">
        <strong>Rejection reason:</strong> {row.statusHistory[0].changeReason}
      </p>}
    </section>
    {readiness && canDecide && <DecisionForm id={id} cardId={cardId} reference={row.referenceCode} customer={customer} readiness={readiness} filters={filters} />}
    {details && canDecide && walkInCheckInOpen(row) && <WalkInCheckIn id={id} reference={row.referenceCode} filters={filters} />}
  </article>
}
