'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, Search, SlidersHorizontal, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { dateLabel, statuses } from '@/lib/admin/report-filters'
import { visitTypes } from '@/lib/customer/facility-options'
import { emptyFilters, reservationHref, reservationStatuses, type ReservationFilters } from '@/lib/customer/reservation-options'
import { Input } from '@/components/ui/input'
import { ReservationCalendar } from '@/components/shared/reservation-calendar'

type Range = { from: string; to: string }
function rangeLabel({ from, to }: Range) {
  if (!from) return 'Visit date'
  return to && to !== from ? dateLabel(from) + ' – ' + dateLabel(to) : dateLabel(from)
}

function VisitChoices({ value, change }: { value: ReservationFilters['visit']; change: (value: ReservationFilters['visit']) => void }) {
  return <div className="reservation-choice-group" role="group" aria-label="Visit type">
    <button type="button" onClick={() => change('')} aria-pressed={!value}>All</button>
    {(['day_tour', 'overnight'] as const).map(type => <button key={type} type="button" onClick={() => change(type)} aria-pressed={value === type}>
      {visitTypes[type].label}
    </button>)}
  </div>
}

export function ReservationFiltersBar({ filters, today }: { filters: ReservationFilters; today: string }) {
  const router = useRouter()
  const [busy, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [calendar, setCalendar] = useState(false)
  const [draft, setDraft] = useState(filters)
  if (filters.tab === 'requests') return null
  const availableStatuses = reservationStatuses[filters.tab]
  function apply(next: ReservationFilters) {
    startTransition(() => router.push(reservationHref({ ...next, page: 1 }), { scroll: false }))
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    apply({ ...filters, q })
  }
  const chips = [
    ...(filters.q ? [{ label: 'Search: ' + filters.q, next: { ...filters, q: '' } }] : []),
    ...(filters.status ? [{ label: statuses[filters.status], next: { ...filters, status: '' as const } }] : []),
    ...(filters.visit ? [{ label: visitTypes[filters.visit].label, next: { ...filters, visit: '' as const } }] : []),
    ...(filters.from ? [{ label: rangeLabel(filters), next: { ...filters, from: '', to: '' } }] : []),
  ]
  const selected = Number(!!filters.status) + Number(!!filters.from) + Number(!!filters.visit)
  return <div className="reservation-toolbar">
    <div className="reservation-tool-row">
      <form className="reservation-search" role="search" onSubmit={search}>
        <label className="sr-only" htmlFor="reservation-search">Search by reference or facility</label>
        <Input key={filters.q} id="reservation-search" name="q" type="search" maxLength={100} defaultValue={filters.q} placeholder="Search reference or facility" />
        <button type="submit" className="reservation-icon" aria-label="Search reservations" disabled={busy}><Search size={18} /></button>
      </form>
      <div className="reservation-quick-visits"><VisitChoices value={filters.visit} change={visit => apply({ ...filters, visit })} /></div>
      <Dialog.Root open={open} onOpenChange={value => {
        if (value) { setDraft(filters); setCalendar(!!filters.from) }
        setOpen(value)
      }}>
        <Dialog.Trigger className="customer-button reservation-filter-button" data-selected={selected > 0}>
          <SlidersHorizontal size={16} aria-hidden="true" />Filters{selected > 0 && <span className="reservation-count">{selected}</span>}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="customer-overlay" />
          <Dialog.Content className="customer-sheet reservation-filter-sheet" aria-describedby={undefined}>
            <Dialog.Title>Filters</Dialog.Title>
            <Dialog.Close className="customer-sheet-close" aria-label="Close filters"><X size={20} /></Dialog.Close>
            <fieldset>
              <legend>Reservation status</legend>
              <div className="reservation-choice-group">
                <button type="button" aria-pressed={!draft.status} onClick={() => setDraft({ ...draft, status: '' })}>All statuses</button>
                {availableStatuses.map(status => <button type="button" key={status} aria-pressed={draft.status === status}
                  onClick={() => setDraft({ ...draft, status: draft.status === status ? '' : status })}>{statuses[status]}</button>)}
              </div>
            </fieldset>
            <fieldset>
              <legend>Visit type</legend>
              <VisitChoices value={draft.visit} change={visit => setDraft({ ...draft, visit })} />
            </fieldset>
            <button type="button" className="customer-button reservation-date-toggle" aria-expanded={calendar} onClick={() => setCalendar(!calendar)}>
              <CalendarDays size={16} aria-hidden="true" />{rangeLabel(draft)}
            </button>
            {calendar && <ReservationCalendar today={today} range={draft} onSelect={range => setDraft({ ...draft, ...range })} />}
            <div className="reservation-filter-footer">
              <button type="button" className="customer-button" onClick={() => setDraft({ ...emptyFilters, tab: filters.tab, q: filters.q })}>Reset</button>
              <button type="button" className="customer-button customer-primary" onClick={() => { apply(draft); setOpen(false) }}>Apply filters</button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
    {!!chips.length && <div className="reservation-chips" aria-label="Active filters">
      {chips.map(({ label, next }) => <button key={label} type="button" onClick={() => apply(next)} aria-label={'Remove ' + label}>
        <span>{label}</span><X size={14} aria-hidden="true" />
      </button>)}
      <button type="button" className="reservation-clear" onClick={() => apply({ ...emptyFilters, tab: filters.tab })}>Clear All</button>
    </div>}
    <span className="sr-only" role="status">{busy ? 'Updating reservations' : ''}</span>
  </div>
}
