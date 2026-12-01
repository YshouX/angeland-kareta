'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { CalendarDays, CalendarMinus, Clock3, History } from 'lucide-react'
import { ReservationEmpty, ReservationPanel, ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { ReservationResultsSkeleton } from '@/components/admin/reservation-skeleton'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { AdminLayoutToggle, useAdminLayoutView } from '@/components/admin/layout-toggle'
import { bookingUrl, type BookingFilters } from './booking-filters'
import { WalkInReservation } from './walk-in/walk-in-dialog'

const views = [{ status: 'pending', label: 'Awaiting approval', Icon: Clock3 }, { status: 'history', label: 'Booking history', Icon: History }] as const

export function BookingControls({ filters, dashboardSummary, count, saved, canCreate, list, grid, children }: {
  filters: BookingFilters; dashboardSummary?: string; count: number; saved?: 'confirmed' | 'rejected'; canCreate: boolean; list: ReactNode; grid: ReactNode; children: ReactNode
}) {
  const { choices, pending, updating, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, bookingUrl)
  const [view, selectView] = useAdminLayoutView('reserba-admin-booking-view')
  return <ReservationPanel>
    <ReservationPanelControls title={filters.customer ? 'Customer reservations' : filters.status === 'all' || filters.dashboard ? 'Reservations' : 'Booking records'} count={count} noun="reservation" pending={pending} search={
      <div className="flex min-w-0 flex-wrap items-end gap-2">
        <div className="min-w-36 flex-1">
          <ReservationSearch label="Reservation reference" input={{ id: 'booking-search', maxLength: 50, value: search, placeholder: filters.customer ? 'Exact reservation reference' : 'e.g. RA-12345',
            onChange: event => scheduleSearch(event.target.value) }} onSubmit={() => apply({})} onClear={() => clearSearch()} />
        </div>
        <AdminLayoutToggle label="Booking layout" view={view} onChange={selectView} />
        {canCreate && <WalkInReservation />}
      </div>
    }>
      <div role="group" aria-label="Booking status" className="flex flex-wrap gap-2">
        {(filters.customer || filters.dashboard ? [{ status: 'all', label: 'All reservations', Icon: CalendarDays } as const, ...views] : views).map(({ status, label, Icon }) => <button key={status} type="button" className={reservationPill}
          aria-pressed={choices.status === status} data-selected={choices.status === status} onClick={() => apply({ status })}>
          <Icon size={17} aria-hidden="true" />{label}
        </button>)}
        {filters.customer && <Link className="admin-text-action min-h-11!" href="/admin/reservations">Clear customer filter</Link>}
        <label className="flex min-h-11 items-center gap-2 text-sm text-muted">Source
          <select className="min-h-11 min-w-0 rounded-control border border-line bg-field px-2 text-base text-ink"
            value={choices.channel ?? ''} onChange={event => apply({ channel: event.target.value as BookingFilters['channel'] || undefined })}>
            <option value="">All channels</option><option value="online">Online</option><option value="walk_in">Walk-in</option>
          </select>
        </label>
      </div>
      {dashboardSummary && <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
        <span>Dashboard filters · {dashboardSummary}</span>
        <button type="button" className="admin-text-action min-h-11!" onClick={() => apply({ dashboard: undefined, status: 'pending' })}>Return to booking queue</button>
      </div>}
    </ReservationPanelControls>
    {saved && <p role="status" className="border-b border-line bg-sage/55 px-4 py-3 text-sm font-semibold text-forest sm:px-6">
      Reservation {saved}.
    </p>}
    <div aria-busy={pending} data-reservations-pause={updating ? 'true' : undefined} className="@container">
      {pending ? <ReservationResultsSkeleton view={view === 'grid' ? 'bookings' : 'booking-list'} /> : count > 0 ? <>
        {view === 'grid' ? grid : list}{children}
      </> : <div className="rounded-b-panel bg-explore/30">
        <ReservationEmpty Icon={CalendarMinus} title="No bookings in this view" description={filters.dashboard
          ? 'No reservations match the selected filters.' : filters.q ? 'No reservations match this reference in the selected view.'
          : filters.status === 'all' ? 'No reservations have been recorded.' : filters.status === 'pending'
            ? 'Nothing is waiting for approval in this view. New pending bookings appear here.'
            : 'Reviewed reservations will appear here after a decision is recorded.'}>
          {filters.status === 'pending' && <button type="button" className="admin-button min-h-11!" onClick={() => apply({ status: 'history' })}>
            View booking history
          </button>}
        </ReservationEmpty>
      </div>}
    </div>
  </ReservationPanel>
}
