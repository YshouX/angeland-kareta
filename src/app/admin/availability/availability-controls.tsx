'use client'

import { useOptimistic, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ReservationCalendar } from '@/components/shared/reservation-calendar'
import { facilityCategories, visitTypes } from '@/lib/customer/facility-options'
import {
  availabilityFilters, calendarHref, calendarMax, calendarMin, calendarStatuses, calendarViews, defaultCalendarFilters,
  calendarBounds, calendarRangeError, calendarRangeLabel, shiftCalendarSelection, type CalendarQuery, type CalendarRange,
} from '@/lib/admin/facility-schedule'
import type { FacilityChoice } from '@/lib/admin/facility-schedule-data'
import { ScheduleSkeleton } from './schedule-skeleton'

function ScheduleDatePicker({ selection, today, onApply }: {
  selection: CalendarRange; today: string; onApply: (patch: Partial<CalendarQuery>) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(selection)
  const caption = calendarRangeLabel(selection)
  const error = calendarRangeError(draft.from, draft.to)
  function apply(patch: Partial<CalendarQuery>) {
    onApply(patch)
    setOpen(false)
  }

  return <Dialog open={open} onOpenChange={next => {
    if (next) setDraft(selection)
    setOpen(next)
  }}>
    <DialogTrigger type="button" className="facility-calendar-control" aria-label={`Calendar date range: ${caption}`}>
      <CalendarDays size={16} className="shrink-0" aria-hidden />{caption}
    </DialogTrigger>
    <DialogContent className="facility-calendar-date-dialog" data-reservations-pause={open ? 'true' : undefined}>
      <DialogTitle className="pe-10 text-lg font-bold text-forest">Select date range</DialogTitle>
      <DialogDescription>Select a start and end date.</DialogDescription>
      <ReservationCalendar today={today} range={draft} min={calendarMin} max={calendarMax} onSelect={setDraft} />
      <p className="text-xs text-muted" role="status">{calendarRangeLabel(draft)}</p>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
      <div className="grid grid-cols-[1fr_1.4fr] gap-2">
        <Button type="button" variant="outline" onClick={() => apply({ date: today, view: 'day', range: undefined })}>Today</Button>
        <Button type="button" disabled={!!error} onClick={() => apply({ date: draft.from, range: draft })}>Apply date range</Button>
      </div>
    </DialogContent>
  </Dialog>
}

export function AvailabilityControls({ query, today, periodLabel, facilities, children }: {
  query: CalendarQuery; today: string; periodLabel: string; facilities: FacilityChoice[]; children: ReactNode
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selected, setSelected] = useOptimistic(query)
  const previous = shiftCalendarSelection(selected, -1)
  const next = shiftCalendarSelection(selected, 1)
  const { start, end } = calendarBounds(selected)
  const active = Object.keys(defaultCalendarFilters)
    .filter(key => selected[key as keyof typeof defaultCalendarFilters]).length

  function apply(patch: Partial<CalendarQuery>) {
    const updated = { ...selected, ...patch }
    if (calendarHref(updated) === calendarHref(selected)) return
    startTransition(() => {
      setSelected(updated)
      router.replace(calendarHref(updated), { scroll: false })
    })
  }

  return <>
    <header className="facility-calendar-toolbar">
      <div className="facility-calendar-toolbar-line">
        <div className="min-w-0">
          <h2 className="text-xl font-bold leading-tight text-forest">Facility schedule</h2>
          <p className="mt-1 text-sm text-muted" aria-live="polite">{periodLabel} · Philippine time</p>
        </div>
        <div className="facility-calendar-toolbar-line">
          <div className="facility-calendar-group facility-calendar-navigation" role="group" aria-label="Calendar navigation">
            <button type="button" aria-label="Previous period" disabled={!previous} onClick={() => { if (previous) apply(previous) }}><ChevronLeft size={18} aria-hidden /></button>
            <ScheduleDatePicker selection={{ from: start, to: end }} today={today} onApply={apply} />
            <button type="button" aria-label="Next period" disabled={!next} onClick={() => { if (next) apply(next) }}><ChevronRight size={18} aria-hidden /></button>
          </div>
        </div>
      </div>
      <div className="facility-calendar-toolbar-line">
        <div className="flex flex-wrap items-center gap-2">
          <div className="facility-calendar-group" role="group" aria-label="Calendar view">
            {(Object.entries(calendarViews) as [CalendarQuery['view'], string][]).map(([view, label]) =>
              <button key={view} type="button" aria-pressed={!selected.range && view === selected.view} onClick={() => apply({ view, range: undefined })}>{label}</button>)}
          </div>
          <div className="facility-calendar-group" role="group" aria-label="Visit type">
            {([['', 'All visit types'], ...Object.entries(visitTypes).map(([key, visit]) => [key, visit.label])] as [CalendarQuery['visit'], string][]).map(([visit, label]) =>
              <button key={visit} type="button" aria-pressed={visit === selected.visit} onClick={() => apply({ visit })}>{label}</button>)}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="min-w-0 max-w-full">
            <span className="sr-only">Facility</span>
            <select className="facility-calendar-select facility-calendar-choice" value={selected.facility}
              onChange={event => apply({ facility: event.target.value })}>
              <option value="">All facilities</option>
              {facilities.filter(choice => !selected.category || choice.category === selected.category).map(choice =>
                <option key={choice.id} value={choice.id}>{choice.name}</option>)}
            </select>
          </label>
          <Popover.Root>
            <Popover.Trigger type="button" className="facility-calendar-control" data-active={active > 0}>
              <SlidersHorizontal size={16} aria-hidden /> Filters{active > 0 && <span className="rounded-full bg-forest px-1.5 text-xs text-ivory">{active}</span>}
            </Popover.Trigger>
            <Popover.Portal><Popover.Content aria-label="Calendar filters" className="facility-calendar-popover grid gap-3" align="end" sideOffset={8} collisionPadding={12}>
              <h3 className="font-bold text-forest">Calendar filters</h3>
              <label className="facility-calendar-filter">Facility category
                <select className="facility-calendar-select" value={selected.category}
                  onChange={event => apply({ category: event.target.value as CalendarQuery['category'], facility: '' })}>
                  <option value="">All categories</option>
                  {Object.entries(facilityCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="facility-calendar-filter">Availability for this period
                <select className="facility-calendar-select" value={selected.availability}
                  onChange={event => apply({ availability: event.target.value as CalendarQuery['availability'] })}>
                  <option value="">All availability</option>
                  {Object.entries(availabilityFilters).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="facility-calendar-filter">Reservation status
                <select className="facility-calendar-select" value={selected.status}
                  onChange={event => apply({ status: event.target.value as CalendarQuery['status'] })}>
                  <option value="">All statuses</option>
                  {Object.entries(calendarStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <button type="button" className="facility-calendar-control justify-self-start" disabled={!active}
                onClick={() => apply(defaultCalendarFilters)}>Reset filters</button>
            </Popover.Content></Popover.Portal>
          </Popover.Root>
        </div>
      </div>
    </header>
    <div className="min-w-0" aria-busy={pending} data-reservations-pause={pending ? 'true' : undefined}>
      {pending && <ScheduleSkeleton view={selected.view} />}
      <div hidden={pending}>{children}</div>
    </div>
  </>
}
