'use client'

import type { ReactNode } from 'react'
import { ReservationPanel, ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { ReservationResultsSkeleton } from '@/components/admin/reservation-skeleton'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { requestLabels, requestStatusLabel } from '@/lib/customer/reservation-options'
import { requestUrl, statuses, type Filters } from './request-filters'

const statusChoices = ['', ...statuses] as const
const typeChoices = ['', 'change', 'extension', 'cancellation'] as const

export function RequestFilterControls({ filters, count, children }: { filters: Filters; count: number; children: ReactNode }) {
  const { choices, pending, updating, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, requestUrl)

  return <ReservationPanel>
    <ReservationPanelControls title="Requests" headingId="requests-heading" count={count} noun="request" pending={pending} search={
      <ReservationSearch label="Search requests" input={{ id: 'request-search', maxLength: 100, value: search, placeholder: 'Reference or customer',
        onChange: event => scheduleSearch(event.target.value) }} onSubmit={() => apply({})} onClear={() => clearSearch()} />
    }>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">Review status</legend>
          <div className="flex flex-wrap gap-2">
            {statusChoices.map(value => <FilterButton key={value} label={value ? requestStatusLabel(value) : 'All'}
              pressed={choices.status === value} onClick={() => apply({ status: choices.status === value ? '' : value })} />)}
          </div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">Request type</legend>
          <div className="flex flex-wrap gap-2">
            {typeChoices.map(value => <FilterButton key={value} label={value ? requestLabels[value] : 'All types'}
              pressed={choices.type === value} onClick={() => apply({ type: choices.type === value ? '' : value })} />)}
          </div>
        </fieldset>
        {(choices.status || choices.type || search.trim()) && <button type="button" onClick={() => clearSearch({ status: '', type: '' })}
          className="min-h-11 rounded-control px-2 text-sm font-semibold text-forest hover:bg-explore">
          Clear All
        </button>}
      </div>
    </ReservationPanelControls>
    <div className="min-w-0" aria-busy={pending} data-reservations-pause={updating ? 'true' : undefined}>
      {pending ? <ReservationResultsSkeleton view="requests" /> : children}
    </div>
  </ReservationPanel>
}

function FilterButton({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return <button type="button" className={reservationPill} aria-pressed={pressed} data-selected={pressed} onClick={onClick}>{label}</button>
}
