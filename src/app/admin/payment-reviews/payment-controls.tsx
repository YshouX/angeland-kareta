'use client'

import { useState, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Input } from '@/components/ui/input'
import { ReservationPanelControls, ReservationSearch, reservationPill } from '@/components/admin/reservation-workspace'
import { useReservationFilters } from '@/components/admin/use-reservation-filters'
import { adminPaymentHref, reviewMethods, reviewStatuses, type AdminPaymentFilters } from '@/lib/admin/payment-filters'
import { dateLabel, validDate } from '@/lib/admin/report-filters'
import { PaymentResultsSkeleton } from './payment-table'

function DateRange({ from, to, onChange }: {
  from: string; to: string; onChange: (dates: Pick<AdminPaymentFilters, 'from' | 'to'>) => void
}) {
  const [dates, setDates] = useState({ from, to })
  const dateError = ({ from, to }: typeof dates) =>
    (from && !validDate(from)) || (to && !validDate(to)) ? 'Enter a valid date.'
      : from && to && from > to ? 'The end date must be on or after the start date.' : ''
  const label = from && to ? `${dateLabel(from)} – ${dateLabel(to)}` :
    from ? `From ${dateLabel(from)}` : to ? `Through ${dateLabel(to)}` : 'Payment date'

  function change(field: 'from' | 'to', value: string) {
    const next = { ...dates, [field]: value }
    setDates(next)
    if (!dateError(next)) onChange(next)
  }

  return <Popover.Root onOpenChange={open => { if (open) setDates({ from, to }) }}>
    <Popover.Trigger className={reservationPill} data-selected={!!(from || to)}>
      <CalendarDays size={16} aria-hidden="true" />{label}
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="z-50 grid w-[min(21rem,calc(100vw-2rem))] gap-3 rounded-panel border border-line bg-field p-4 shadow-lg"
        align="start" sideOffset={8} aria-label="Payment date range">
        <label className="grid gap-1 text-sm font-semibold">From
          <Input type="date" max="9999-12-31" value={dates.from} onChange={event => change('from', event.target.value)} className="min-h-11 text-base" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Through
          <Input type="date" max="9999-12-31" value={dates.to} onChange={event => change('to', event.target.value)} className="min-h-11 text-base" />
        </label>
        {dateError(dates) && <p role="alert" className="text-sm text-error">{dateError(dates)}</p>}
        <Popover.Close className="admin-button min-h-11!">Done</Popover.Close>
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}

export function PaymentControls({ filters, count, children }: {
  filters: AdminPaymentFilters; count: number; children: ReactNode
}) {
  const { choices, pending, search, apply, scheduleSearch, clearSearch } = useReservationFilters(filters, adminPaymentHref)
  const transactions = filters.tab === 'transactions'
  const filtered = choices.status || choices.method || choices.from || choices.to || search
  return <>
    <ReservationPanelControls headingId="payment-results-title" title={transactions ? 'Transactions' : 'Outstanding balances'}
      count={count} noun={transactions ? 'transaction' : 'reservation'} pending={pending}
      search={<ReservationSearch label={transactions ? 'Search transactions' : 'Search balances'}
        input={{ id: 'payment-search', maxLength: 100, value: search, placeholder: transactions ? 'Reference or customer' : 'Reference, customer, or facility',
          onChange: event => scheduleSearch(event.target.value) }}
        onClear={clearSearch} onSubmit={() => apply({})} />}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {transactions && <>
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Verification status</legend>
            <div className="flex flex-wrap gap-1.5">
              {([['', 'All'], ...Object.entries(reviewStatuses)] as [AdminPaymentFilters['status'], string][]).map(([value, label]) =>
                <button key={value} type="button" className={reservationPill} data-selected={choices.status === value}
                  aria-pressed={choices.status === value} onClick={() => apply({ status: value })}>{label}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Payment method</legend>
            <div className="flex flex-wrap gap-1.5">
              {([['', 'All'], ...Object.entries(reviewMethods)] as [AdminPaymentFilters['method'], string][]).map(([value, label]) =>
                <button key={value} type="button" className={reservationPill} data-selected={choices.method === value}
                  aria-pressed={choices.method === value} onClick={() => apply({ method: value })}>{label}</button>)}
            </div>
          </fieldset>
          <DateRange from={choices.from} to={choices.to} onChange={apply} />
        </>}
        {filtered && <button type="button" className="admin-text-action min-h-11!" onClick={() =>
          clearSearch({ status: '', method: '', from: '', to: '' })}>Clear All</button>}
      </div>
    </ReservationPanelControls>
    <div aria-busy={pending}>{pending ? <PaymentResultsSkeleton tab={filters.tab} /> : children}</div>
  </>
}
