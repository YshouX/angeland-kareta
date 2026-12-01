'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { UserPlus } from 'lucide-react'
import { ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { allStaff, staffHref, type StaffFilters } from '@/lib/admin/staff-filters'
import type { StaffRoleOption } from '@/lib/admin/staff-accounts'
import { StaffSkeleton } from './staff-table'

const states = [['', 'All'], ['active', 'Active'], ['disabled', 'Disabled']] as const

export function StaffControls({ filters, count, roles, children }: { filters: StaffFilters; count: number; roles: StaffRoleOption[]; children: ReactNode }) {
  const { choices, pending, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, staffHref)
  return <>
    <ReservationPanelControls title="Staff accounts" headingId="staff-results-title" count={count} noun="staff member" pending={pending}
      search={<ReservationSearch label="Search staff" input={{ id: 'staff-search', value: search, maxLength: 100,
        placeholder: 'Name or email', onChange: event => scheduleSearch(event.target.value) }}
      onSubmit={() => apply({})} onClear={clearSearch} />}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold">Account status</legend>
          <div className="flex flex-wrap gap-1.5">{states.map(([value, label]) => <button key={value} type="button"
            className={reservationPill} aria-pressed={choices.status === value} data-selected={choices.status === value}
            onClick={() => apply({ status: value })}>{label}</button>)}</div>
        </fieldset>
        <label className="grid min-w-0 max-w-full gap-1.5 text-sm font-semibold">Assigned role
          <select value={choices.role} data-selected={!!choices.role} onChange={event => apply({ role: event.target.value })}
            className="min-h-11 min-w-0 max-w-full rounded-field border border-line px-3 text-base font-normal text-forest data-[selected=true]:bg-sage md:text-sm">
            <option value="">All Roles</option>
            {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>
        {(choices.status || choices.role || search) && <button type="button" className="admin-text-action min-h-11!"
          onClick={() => clearSearch(allStaff)}>Clear All</button>}
        <Link href={staffHref(filters, { add: '1' })} scroll={false} prefetch={false}
          className="admin-button admin-primary min-h-11! sm:ml-auto"><UserPlus size={17} aria-hidden />Add Staff</Link>
      </div>
    </ReservationPanelControls>
    <div aria-busy={pending}>{pending ? <StaffSkeleton /> : children}</div>
  </>
}
