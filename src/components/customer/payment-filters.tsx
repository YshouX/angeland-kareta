'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, Search, SlidersHorizontal, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Input } from '@/components/ui/input'
import { customerPaymentFilterLabels, emptyPaymentFilters, paymentHref, paymentMethods, rangeCaption, type PaymentFilters } from '@/lib/customer/payment-options'
import { ReservationCalendar } from '@/components/shared/reservation-calendar'

function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: Record<T, string>; value: T | ''; onChange: (value: T | '') => void
}) {
  return <div className="reservation-choice-group" role="group" aria-label={label}>
    <button type="button" onClick={() => onChange('')} aria-pressed={!value}>All</button>
    {(Object.keys(options) as T[]).map(key => <button key={key} type="button" aria-pressed={value === key}
      onClick={() => onChange(value === key ? '' : key)}>{options[key]}</button>)}
  </div>
}

export function PaymentFiltersBar({ filters, today, reservation }: { filters: PaymentFilters; today: string; reservation?: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const [draft, setDraft] = useState(filters)
  const apply = (value: PaymentFilters) => startTransition(() => router.push(paymentHref({ ...value, page: 1 }), { scroll: false }))

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    apply({ ...filters, q })
  }

  const chips = [
    ...(filters.q ? [{ label: 'Search: ' + filters.q, next: { ...filters, q: '' } }] : []),
    ...(filters.reservation ? [{ label: reservation ?? 'Reservation', next: { ...filters, reservation: undefined } }] : []),
    ...(filters.method ? [{ label: paymentMethods[filters.method], next: { ...filters, method: '' as const } }] : []),
    ...(filters.status ? [{ label: customerPaymentFilterLabels[filters.status], next: { ...filters, status: '' as const } }] : []),
    ...(filters.from ? [{ label: rangeCaption(filters, ''), next: { ...filters, from: '', to: '' } }] : []),
  ]
  const active = Number(!!filters.method) + Number(!!filters.status) + Number(!!filters.from)
  return <div className="reservation-toolbar">
    <div className="reservation-tool-row">
      <form className="reservation-search" role="search" onSubmit={search}>
        <label className="sr-only" htmlFor="payment-search">Search payment reference, reservation reference, or facility</label>
        <Input id="payment-search" key={filters.q} name="q" type="search" maxLength={100} defaultValue={filters.q} placeholder="Search reference or facility" />
        <button className="reservation-icon" type="submit" disabled={pending} aria-label="Search payments"><Search size={17} /></button>
      </form>
      <div className="reservation-quick-visits"><Choices label="Payment method" options={paymentMethods} value={filters.method}
        onChange={method => apply({ ...filters, method })} /></div>
      <Dialog.Root open={open} onOpenChange={next => {
        if (next) { setDraft(filters); setDateOpen(!!filters.from) }
        setOpen(next)
      }}>
        <Dialog.Trigger className="customer-button reservation-filter-button" data-selected={active > 0}>
          <SlidersHorizontal size={16} aria-hidden="true" />Filters{active > 0 && <span className="reservation-count">{active}</span>}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="customer-overlay" />
          <Dialog.Content className="customer-sheet reservation-filter-sheet" aria-describedby={undefined}>
            <Dialog.Title>Filters</Dialog.Title>
            <Dialog.Close className="customer-sheet-close" aria-label="Close filters"><X size={20} /></Dialog.Close>
            <fieldset><legend>Payment method</legend><Choices label="Payment method" options={paymentMethods} value={draft.method}
              onChange={method => setDraft({ ...draft, method })} /></fieldset>
            <fieldset><legend>Payment status</legend><Choices label="Payment status" options={customerPaymentFilterLabels} value={draft.status}
              onChange={status => setDraft({ ...draft, status })} /></fieldset>
            <button type="button" className="customer-button reservation-date-toggle" aria-expanded={dateOpen} onClick={() => setDateOpen(!dateOpen)}>
              <CalendarDays size={16} aria-hidden="true" />{rangeCaption(draft, 'Payment or submission date')}
            </button>
            {dateOpen && <ReservationCalendar range={draft} today={today} onSelect={value => setDraft({ ...draft, ...value })} />}
            <div className="reservation-filter-footer">
              <button type="button" className="customer-button" onClick={() => setDraft({ ...draft, method: '', status: '', from: '', to: '' })}>Reset</button>
              <button type="button" className="customer-button customer-primary" onClick={() => { apply(draft); setOpen(false) }}>Apply filters</button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
    {chips.length > 0 && <div className="reservation-chips" aria-label="Active filters">
      {chips.map(({ label, next }) => <button key={label} type="button" onClick={() => apply(next)} aria-label={'Remove ' + label}>
        <span>{label}</span><X size={14} aria-hidden="true" />
      </button>)}
      <button type="button" className="reservation-clear" onClick={() => apply(emptyPaymentFilters)}>Clear All</button>
    </div>}
    <span className="sr-only" role="status">{pending ? 'Updating payments' : ''}</span>
  </div>
}
