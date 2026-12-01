'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useOptimistic, useState, useTransition, type ReactNode } from 'react'
import { CalendarDays, ChartNoAxesColumnIncreasing, FileBarChart2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { adminSectionTab } from '@/components/admin/reservation-navigation'
import { reservationPill } from '@/components/admin/reservation-workspace'
import { facilityCategories, visitTypes } from '@/lib/customer/facility-options'
import {
  analyticsBasis, analyticsChannels, analyticsHref, analyticsRangeError, analyticsRanges, analyticsReports,
  analyticsTabs, type AnalyticsQuery,
} from '@/lib/admin/analytics-filters'
import { AnalyticsSkeleton } from './analytics-skeleton'

const icons = { overview: ChartNoAxesColumnIncreasing, tourists: Users, reports: FileBarChart2 }
const selectStyle = 'min-h-11 min-w-0 max-w-full rounded-field border border-line bg-field px-3 text-base font-normal text-forest md:text-sm data-[active=true]:bg-sage'

function CustomRange({ query, apply }: { query: AnalyticsQuery; apply: (patch: Partial<AnalyticsQuery>) => void }) {
  const [open, setOpen] = useState(false)
  const [dates, setDates] = useState({ start: query.start, end: query.end })
  const [error, setError] = useState('')
  return <Dialog open={open} onOpenChange={value => {
    if (value) {
      setDates({ start: query.start, end: query.end })
      setError('')
    }
    setOpen(value)
  }}>
    <DialogTrigger asChild><button type="button" className={reservationPill} data-selected={query.range === 'custom'} aria-pressed={query.range === 'custom'}>
      <CalendarDays size={16} aria-hidden />Custom Range
    </button></DialogTrigger>
    <DialogContent>
      <DialogTitle>Custom date range</DialogTitle>
      <DialogDescription>Dates use Philippine time.</DialogDescription>
      <form className="grid min-w-0 gap-4" onSubmit={event => {
        event.preventDefault()
        const invalid = analyticsRangeError(dates.start, dates.end)
        if (invalid) {
          setError(invalid)
          return
        }
        apply({ range: 'custom', ...dates })
        setOpen(false)
      }}>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Start date
            <Input required type="date" value={dates.start} className="min-h-11" onChange={event => setDates({ ...dates, start: event.target.value })} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-sm font-semibold">End date
            <Input required type="date" value={dates.end} className="min-h-11" onChange={event => setDates({ ...dates, end: event.target.value })} />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit">Apply range</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>
}

export function AnalyticsControls({ query, periodLabel, children }: {
  query: AnalyticsQuery; periodLabel: string; children: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selected, select] = useOptimistic(query)
  function apply(patch: Partial<AnalyticsQuery>) {
    const next = { ...selected, ...patch }
    const href = analyticsHref(next)
    if (!pending && href === analyticsHref(query)) return
    startTransition(() => {
      select(next)
      router.replace(href, { scroll: false })
    })
  }
  const basis = analyticsBasis[query.tab === 'reports' ? query.report : query.tab]
  return <>
    <nav className="analytics-no-print grid min-w-0 grid-cols-3 gap-1 border-b border-line sm:flex sm:gap-2" aria-label="Analytics sections">
      {Object.entries(analyticsTabs).map(([key, label]) => {
        const tab = key as AnalyticsQuery['tab']
        const Icon = icons[tab]
        return <Link key={key} href={analyticsHref({ ...query, tab })} aria-current={tab === query.tab ? 'page' : undefined}
          className={adminSectionTab}><Icon size={17} aria-hidden className="shrink-0" />{label}</Link>
      })}
    </nav>
    <section className="analytics-no-print admin-card grid min-w-0 gap-3 p-4 sm:p-5" aria-label="Analytics filters">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-forest">Reporting period</h2>
          <p className="mt-0.5 text-sm text-muted">{periodLabel} · Philippine time</p>
        </div>
        {query.tab === 'reports' && <label className="grid min-w-0 max-w-full gap-1 text-sm font-semibold">Report type
          <select className={selectStyle} value={selected.report}
            onChange={event => apply({ report: event.target.value as AnalyticsQuery['report'] })}>
            {Object.entries(analyticsReports).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
        {(Object.entries(analyticsRanges).filter(([range]) => range !== 'custom') as [AnalyticsQuery['range'], string][]).map(([value, label]) =>
          <button type="button" className={reservationPill} key={value} aria-pressed={selected.range === value}
            data-selected={selected.range === value} onClick={() => apply({ range: value })}>{label}</button>)}
        <CustomRange query={selected} apply={apply} />
      </div>
      <div className="flex min-w-0 flex-wrap items-end gap-x-6 gap-y-3 border-t border-line pt-3">
        <fieldset className="min-w-0">
          <legend className="mb-1 text-xs font-semibold">Visit type</legend>
          <div className="flex flex-wrap gap-1.5">{([['', 'All visits'], ...Object.entries(visitTypes).map(([key, type]) => [key, type.label])] as [AnalyticsQuery['visit'], string][])
            .map(([key, label]) => <button type="button" key={key} className={reservationPill} data-selected={selected.visit === key}
              aria-pressed={selected.visit === key} onClick={() => apply({ visit: key })}>{label}</button>)}</div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="mb-1 text-xs font-semibold">Booking channel</legend>
          <div className="flex flex-wrap gap-1.5">{([['', 'All channels'], ...Object.entries(analyticsChannels)] as [AnalyticsQuery['channel'], string][])
            .map(([key, label]) => <button type="button" key={key} className={reservationPill} data-selected={selected.channel === key}
              aria-pressed={selected.channel === key} onClick={() => apply({ channel: key })}>{label}</button>)}</div>
        </fieldset>
        <label className="grid min-w-0 max-w-full gap-1 text-xs font-semibold">Facility category
          <select className={selectStyle} value={selected.category} data-active={!!selected.category}
            onChange={event => apply({ category: event.target.value as AnalyticsQuery['category'] })}>
            <option value="">All categories</option>
            {Object.entries(facilityCategories).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        {(selected.channel || selected.visit || selected.category) && <button type="button" className="admin-text-action min-h-11!"
          onClick={() => apply({ channel: '', visit: '', category: '' })}>Clear All</button>}
      </div>
      <p className="text-xs text-muted">{basis}</p>
    </section>
    <div className="min-w-0" aria-busy={pending}>{pending ? <AnalyticsSkeleton tab={selected.tab} /> : children}</div>
  </>
}
