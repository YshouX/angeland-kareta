'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { auditHref, auditModules, auditRanges, auditResults, auditRoles, defaultAuditFilters, type AuditFilters } from '@/lib/admin/audit-filters'
import { dateLabel, rangeError } from '@/lib/admin/report-filters'
import { AuditLive } from './audit-live'
import { AuditSkeleton } from './audit-table'

function FilterPills({ label, all, options, selected, onSelect }: {
  label: string; all: string; options: Record<string, string>; selected: string; onSelect: (key: string) => void
}) {
  return <fieldset className="min-w-0">
    <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
    <div className="flex flex-wrap gap-1.5">{[['', all], ...Object.entries(options)].map(([key, text]) => <button key={key} type="button"
      aria-pressed={selected === key} data-selected={selected === key} className={reservationPill} onClick={() => onSelect(key)}>{text}</button>)}</div>
  </fieldset>
}

export function AuditControls({ filters, count, today, dialogOpen, children }: {
  filters: AuditFilters; count: number; today: string; dialogOpen: boolean; children: ReactNode
}) {
  const { choices, pending, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, auditHref)
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [rangeMessage, setRangeMessage] = useState('')
  const filtered = search || choices.role || choices.module || choices.result || choices.range || choices.actor
  return <>
    <ReservationPanelControls title="System activity" headingId="audit-results-title" count={count} noun="activity" plural="activities" pending={pending}
      search={<ReservationSearch label="Search activity" input={{ id: 'audit-search', value: search, maxLength: 100,
        placeholder: 'Name, action, or reference', onChange: event => scheduleSearch(event.target.value) }}
      onSubmit={() => apply({})} onClear={clearSearch} />}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <FilterPills label="Date range" all="All dates" options={auditRanges} selected={choices.range} onSelect={key => {
          if (key === 'custom') {
            setRange({ from: choices.from || today, to: choices.to || today })
            setRangeMessage('')
          } else apply({ range: key as AuditFilters['range'], from: '', to: '' })
        }} />
        <FilterPills label="User role" all="All roles" options={auditRoles} selected={choices.role}
          onSelect={key => apply({ role: key as AuditFilters['role'] })} />
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Module
          <select value={choices.module} onChange={event => apply({ module: event.target.value as AuditFilters['module'] })}
            className="min-h-11 min-w-0 rounded-field border border-line px-3 text-base font-normal text-forest data-[selected=true]:bg-sage md:text-sm"
            data-selected={!!choices.module}>
            <option value="">All Modules</option>
            {Object.entries(auditModules).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <FilterPills label="Result" all="All results" options={auditResults} selected={choices.result}
          onSelect={key => apply({ result: key as AuditFilters['result'] })} />
        {filtered && <button type="button" className="admin-text-action min-h-11!" onClick={() => clearSearch(defaultAuditFilters)}>Clear All</button>}
      </div>
      {choices.range === 'custom' && <p className="flex items-center gap-2 text-sm text-muted"><CalendarDays size={16} aria-hidden="true" />
        {dateLabel(choices.from)} to {dateLabel(choices.to)}</p>}
      {choices.actor && <p className="text-sm text-muted">Staff member #{choices.actor}</p>}
    </ReservationPanelControls>
    <AuditLive page={filters.page} blocker={pending || dialogOpen} latest={auditHref({ ...filters, page: 1 })} />
    <div aria-busy={pending}>{pending ? <AuditSkeleton /> : children}</div>
    <Dialog open={!!range} onOpenChange={open => { if (!open) setRange(null) }}>
      <DialogContent>
        <DialogTitle>Custom date range</DialogTitle>
        <DialogDescription>Dates use Philippine time.</DialogDescription>
        {range && <form className="grid min-w-0 gap-4" onSubmit={event => {
          event.preventDefault()
          const message = rangeError(range.from, range.to)
          if (message) { setRangeMessage(message); return }
          apply({ range: 'custom', ...range })
          setRange(null)
        }}>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Start date<Input type="date" required value={range.from}
              className="min-h-11" onChange={event => setRange({ ...range, from: event.target.value })} /></label>
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">End date<Input type="date" required value={range.to}
              className="min-h-11" onChange={event => setRange({ ...range, to: event.target.value })} /></label>
          </div>
          {rangeMessage && <p className="text-sm text-error" role="alert">{rangeMessage}</p>}
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={() => setRange(null)}>Cancel</Button>
            <Button type="submit">Apply range</Button></div>
        </form>}
      </DialogContent>
    </Dialog>
  </>
}
