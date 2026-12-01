'use client'

import type { ReactNode } from 'react'
import { ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { customerHref, customerMethods, customerStatuses, type CustomerFilters } from '@/lib/admin/customer-filters'
import { CustomerResultsSkeleton } from './customer-table'

export function CustomerControls({ filters, count, children }: { filters: CustomerFilters; count: number; children: ReactNode }) {
  const { choices, pending, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, customerHref)
  return <>
    <ReservationPanelControls title="Registered customers" headingId="customer-results-title" count={count} noun="customer" pending={pending}
      search={<ReservationSearch label="Search customers" input={{ id: 'customer-search', value: search, maxLength: 100,
        placeholder: 'Name, email, or contact number', onChange: event => scheduleSearch(event.target.value) }}
      onSubmit={() => apply({})} onClear={clearSearch} />}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Account status</legend>
          <div className="flex flex-wrap gap-1.5">
            {([['', 'All'], ...Object.entries(customerStatuses)] as [CustomerFilters['status'], string][]).map(([value, label]) =>
              <button key={value} type="button" className={reservationPill} aria-pressed={choices.status === value}
                data-selected={choices.status === value} onClick={() => apply({ status: value })}>{label}</button>)}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Sign-in method</legend>
          <div className="flex flex-wrap gap-1.5">
            {([['', 'All'], ...Object.entries(customerMethods)] as [CustomerFilters['method'], string][]).map(([value, label]) =>
              <button key={value} type="button" className={reservationPill} aria-pressed={choices.method === value}
                data-selected={choices.method === value} onClick={() => apply({ method: value })}>{label}</button>)}
          </div>
        </fieldset>
        {(choices.status || choices.method || search) && <button type="button" className="admin-text-action min-h-11!" onClick={() => clearSearch({ status: '', method: '' })}>Clear All</button>}
      </div>
    </ReservationPanelControls>
    <div aria-busy={pending}>{pending ? <CustomerResultsSkeleton /> : children}</div>
  </>
}
