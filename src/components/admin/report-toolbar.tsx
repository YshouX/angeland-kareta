'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Calendar, Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import {
  basisLabel, categories, defaultFilters, facilityLabel, rangeError, reportHref, statuses,
  type Filters, type ReportFacility, type ReportRange,
} from '@/lib/admin/report-filters'
import { WalkInReservation } from '@/app/admin/reservations/walk-in/walk-in-dialog'

const ranges = { today: 'Today', week: 'Last 7 Days', month: 'This Month', custom: 'Custom Range' } as const
const statusOptions = { all: 'All Statuses', ...statuses }
const basisOptions = { booking: 'Booking Date', visit: 'Visit Date' } as const

function FilterPanel({ applied, onApply, count, facilities }: { applied: Filters; onApply: (draft: Filters) => void; count: number; facilities: ReportFacility[] }) {
  const [open, setOpen] = useState(false)
  const [facilityOpen, setFacilityOpen] = useState(false)
  const [draft, setDraft] = useState<Filters>(applied)
  const chooseFacility = (facility: string) => setDraft({ ...draft, facility })
  return <Popover.Root modal open={open} onOpenChange={next => {
    if (next) { setDraft(applied); setFacilityOpen(false) }
    setOpen(next)
  }}>
    <Popover.Trigger className="admin-button admin-filters-trigger" data-selected={count > 0} aria-label={count ? `Filters, ${count} applied` : 'Filters'}>
      <SlidersHorizontal size={15} />Filters{count > 0 && <span className="admin-filter-count" aria-hidden="true">{count}</span>}
    </Popover.Trigger>
    <Popover.Portal><Popover.Content className="admin-floating admin-filter-panel" align="end" sideOffset={11} collisionPadding={12} aria-labelledby="admin-filter-title">
      <div className="admin-floating-heading"><h3 id="admin-filter-title">Filters</h3><Popover.Close className="admin-close" aria-label="Close filters"><X size={19} /></Popover.Close></div>
      <fieldset><legend>Date Basis</legend><div className="admin-filter-choices">
        {(Object.keys(basisOptions) as Filters['basis'][]).map(basis => <button type="button" className="admin-button" aria-pressed={draft.basis === basis} onClick={() => setDraft({ ...draft, basis })} key={basis}>{basisOptions[basis]}</button>)}
      </div></fieldset>
      <fieldset><legend>Reservation Status</legend><div className="admin-filter-choices">
        {(Object.keys(statusOptions) as Filters['status'][]).map(status => <button type="button" className="admin-button" aria-pressed={draft.status === status} onClick={() => setDraft({ ...draft, status })} key={status}>{statusOptions[status]}</button>)}
      </div></fieldset>
      <fieldset><legend>Facility</legend>
        <button type="button" className="admin-button admin-facility-trigger" aria-expanded={facilityOpen} aria-controls="admin-facility-options" onClick={() => setFacilityOpen(!facilityOpen)}>
          {facilityLabel(draft.facility, facilities)}<ChevronDown size={15} />
        </button>
        {facilityOpen && <div className="admin-facility-options" id="admin-facility-options">
          <button type="button" className="admin-facility-choice" aria-pressed={draft.facility === 'all'} onClick={() => chooseFacility('all')}>All Facilities{draft.facility === 'all' && <Check size={16} />}</button>
          <div className="admin-facility-section"><p>Category</p><div className="admin-category-grid">
            {Object.entries(categories).map(([key, label]) => <button type="button" className="admin-facility-choice" aria-pressed={draft.facility === 'category:' + key} onClick={() => chooseFacility('category:' + key)} key={key}>{label}</button>)}
          </div></div>
          <div className="admin-facility-section"><p>Specific Facility</p><div className="admin-specific-facilities">
            {facilities.map(facility => <button type="button" className="admin-facility-choice" aria-pressed={draft.facility === 'facility:' + facility.id} onClick={() => chooseFacility('facility:' + facility.id)} key={facility.id}>
              {facility.name}<small>{facility.category ? categories[facility.category] : facility.type}</small>
            </button>)}
            {facilities.length === 0 && <p>No specific facilities available</p>}
          </div></div>
        </div>}
      </fieldset>
      <div className="admin-filter-footer">
        <button type="button" className="admin-button" onClick={() => setDraft(defaultFilters)}>Reset</button>
        <button type="button" className="admin-button admin-primary" onClick={() => { onApply(draft); setOpen(false) }}>Apply Filters</button>
      </div>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}

function CustomRange({ range, onApply }: { range: ReportRange; onApply: (start: string, end: string) => void }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const start = String(data.get('start') ?? '')
    const end = String(data.get('end') ?? '')
    const message = rangeError(start, end)
    setError(message)
    if (message) return
    onApply(start, end)
    setOpen(false)
  }
  return <Popover.Root modal open={open} onOpenChange={next => { setOpen(next); setError('') }}>
    <Popover.Trigger className="admin-range-button" data-selected={range.preset === 'custom'}>Custom Range <ChevronDown size={13} /></Popover.Trigger>
    <Popover.Portal><Popover.Content className="admin-floating admin-custom-panel" align="end" sideOffset={11} collisionPadding={12} aria-label="Custom Range">
      <h3>Custom Range</h3>
      <form noValidate onSubmit={apply}>
        <label>Start date<input type="date" name="start" defaultValue={range.start} aria-invalid={!!error} aria-describedby={error ? 'admin-range-error' : undefined} required /></label>
        <label>End date<input type="date" name="end" defaultValue={range.end} aria-invalid={!!error} aria-describedby={error ? 'admin-range-error' : undefined} required /></label>
        {error && <p id="admin-range-error" className="admin-range-error" role="alert">{error}</p>}
        <div className="admin-filter-footer"><Popover.Close className="admin-button">Cancel</Popover.Close><button type="submit" className="admin-button admin-primary">Apply</button></div>
      </form>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}

export function ReportToolbar({ filters, range, periodLabel, facilities, showWalkIn = false }: {
  filters: Filters; range: ReportRange; periodLabel: string; facilities: ReportFacility[]; showWalkIn?: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  function apply(next: Filters, preset = range.preset, start = range.start, end = range.end) {
    startTransition(() => router.push(reportHref(next, preset, start, end), { scroll: false }))
  }
  const chips = [
    ...(filters.basis === 'booking' ? [{ key: 'basis' as const, label: 'Date Basis: Booking Date' }] : []),
    ...(filters.status !== 'all' ? [{ key: 'status' as const, label: 'Status: ' + statuses[filters.status] }] : []),
    ...(filters.facility !== 'all' ? [{ key: 'facility' as const, label: (filters.facility.startsWith('category:') ? 'Facility category: ' : 'Facility: ') + facilityLabel(filters.facility, facilities) }] : []),
  ]
  return <section className="admin-overview" aria-labelledby="admin-overview-title">
    <div className="admin-overview-line"><div><h2 id="admin-overview-title">Reporting overview</h2>
      <p className="admin-secondary">{basisLabel(filters.basis)} · {range.preset === 'today' ? 'Today, ' : ''}{periodLabel}{chips.length === 0 && ' · All Statuses · All Facilities'}</p>
    </div>
      <div className="admin-toolbar">
        <div className="admin-range-control" role="group" aria-label="Reporting date range"><Calendar size={16} />
          {(['today', 'week', 'month'] as const).map(preset => <button type="button" className="admin-range-button" aria-pressed={range.preset === preset} key={preset} onClick={() => apply(filters, preset)}>{ranges[preset]}</button>)}
          <CustomRange range={range} onApply={(start, end) => apply(filters, 'custom', start, end)} />
        </div>
        <FilterPanel applied={filters} count={chips.length} onApply={apply} facilities={facilities} />
        {showWalkIn && <WalkInReservation />}
      </div>
    </div>
    {chips.length > 0 && <div className="admin-chips"><span>Applied filters</span>
      {chips.map(chip => <button type="button" key={chip.key} onClick={() => apply({ ...filters, [chip.key]: defaultFilters[chip.key] })} aria-label={'Remove ' + chip.label}>{chip.label}<X size={13} /></button>)}
      <button type="button" className="admin-clear" onClick={() => apply(defaultFilters)}>Clear All</button>
    </div>}
    <span role="status" className="sr-only">{pending ? 'Updating reporting overview' : ''}</span>
  </section>
}
