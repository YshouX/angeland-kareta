'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dateLabel, dateOffset } from '@/lib/admin/report-filters'
import type { DayAvailability } from '@/lib/customer/facility-availability-options'
import './reservation-calendar.css'

const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as const

type Range = { from: string; to: string }
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function ReservationCalendar({ range, today, onSelect, min = '1000-01-01', max = '9999-12-31', bookingDays, selectionValid, onDaySelect, onMonthChange }:  {
  range: Range; today: string; onSelect?: (range: Range) => void; min?: string; max?: string; bookingDays?: Record<string, DayAvailability>; selectionValid?: boolean; onDaySelect?: (day: string) => void; onMonthChange?: (month: string) => void
}) {
  const [month, setMonth] = useState((range.from || today).slice(0, 7) + '-01')
  const [pickingEnd, setPickingEnd] = useState(false)
  const date = new Date(month + 'T00:00:00Z')
  const pad = (date.getUTCDay() + 6) % 7
  date.setUTCMonth(date.getUTCMonth() + 1, 0)
  const count = date.getUTCDate()

  function shift(step: number) {
    const next = new Date(month + 'T00:00:00Z')
    next.setUTCMonth(next.getUTCMonth() + step)
    const nextMonth = next.toISOString().slice(0, 10)
    setMonth(nextMonth)
    onMonthChange?.(nextMonth)
  }

  function select(day: string) {
    if (onDaySelect) { onDaySelect(day); return }
    if (pickingEnd) {
      onSelect?.(day < range.from ? { from: day, to: range.from } : { from: range.from, to: day })
    } else {
      onSelect?.({ from: day, to: day })
    }
    setPickingEnd(!pickingEnd)
  }

  return <div className="reservation-calendar" data-booking-calendar={!!onDaySelect} data-range-valid={selectionValid}>
    <div className="reservation-calendar-month">
      <button type="button" className="reservation-calendar-arrow" onClick={() => shift(-1)} disabled={month <= min.slice(0, 7) + '-01'} aria-label="Previous month"><ChevronLeft size={17} /></button>
      <strong aria-live="polite">{dateLabel(month, { month: 'long', year: 'numeric' })}</strong>
      <button type="button" className="reservation-calendar-arrow" onClick={() => shift(1)} disabled={month >= max.slice(0, 7) + '-01'} aria-label="Next month"><ChevronRight size={17} /></button>
    </div>
    <div className="reservation-calendar-grid">
      {days.map(day => <span key={day} aria-hidden="true">{day}</span>)}
      {Array.from({ length: pad }, (_, i) => <span key={i} />)}
      {Array.from({ length: count }, (_, index) => {
        const day = dateOffset(month, index)
        const state = bookingDays?.[day]
        const label = dateLabel(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
        const role = state?.role === 'arrival' ? 'Arrival' : state?.role === 'checkout' ? 'Checkout' : undefined
        const description = [role, state?.reason].filter(Boolean).join(' · ')
        return <button type="button" key={day} disabled={day < min || day > max || (!!onDaySelect && (!state || state.disabled))}
          data-availability={state?.tone} aria-label={description ? label + ' · ' + description : label}
          title={description || undefined} data-calendar-day={day}
          onKeyDown={onDaySelect ? event => {
            if (!Object.hasOwn(arrows, event.key)) return
            event.preventDefault()
            const step = arrows[event.key as keyof typeof arrows]
            for (let target = index + step; target >= 0 && target < count; target += step) {
              const candidate = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                '[data-calendar-day="' + dateOffset(month, target) + '"]:not(:disabled)')
              if (candidate) { candidate.focus(); break }
            }
          } : undefined}
          data-in-range={!!range.to && day >= range.from && day <= range.to} aria-pressed={day === range.from || day === range.to}
          aria-current={day === today ? 'date' : undefined} onClick={() => select(day)}>{index + 1}</button>
      })}
    </div>
  </div>
}
