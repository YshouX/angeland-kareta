import { facilityCategories, facilityId, visitType, visitTypes, visitWindow, type FacilityCategory } from '@/lib/customer/facility-options'
import { normalizeRate } from '@/lib/customer/reservation-options'
import { dateLabel, dateOffset, manilaDate, statuses, validDate, type SearchParams } from './report-filters'
import { analyticsRangeError, spanDays } from './analytics-filters'

export const calendarPath = '/admin/availability'
export const calendarViews = { day: 'Day', week: 'Week', month: 'Month' } as const
export const availabilityFilters = { available: 'Available', partial: 'Partially Booked', full: 'Fully Booked' } as const
export const availabilityLabels = { ...availabilityFilters, maintenance: 'Maintenance', inactive: 'Inactive', unavailable: 'Unavailable' } as const
export const calendarStatuses = statuses
export const calendarMin = '1001-01-01'
export const calendarMax = '9998-12-31'
export const isCalendarDate = (day: unknown): day is string => validDate(day) && day >= calendarMin && day <= calendarMax
export const calendarMidnight = (day: string) => Date.parse(day + 'T00:00:00+08:00')

const firstOfMonth = (day: string) => day.slice(0, 7) + '-01'
export const weekday = (day: string) => new Date(day + 'T12:00:00Z').getUTCDay()
export type CalendarRange = { from: string; to: string }

export function calendarRangeError(from: unknown, to: unknown) {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return 'Enter valid start and end dates between 1001 and 9998.'
  return analyticsRangeError(from, to)
}

export function calendarRangeLabel({ from, to }: CalendarRange) {
  return from === to ? dateLabel(from) : `${dateLabel(from)} – ${dateLabel(to)}`
}

export const defaultCalendarFilters = { category: '', facility: '', availability: '', status: '', visit: '' } as const
export type CalendarQuery = {
  date: string
  range?: CalendarRange
  view: keyof typeof calendarViews
  category: FacilityCategory | ''
  facility: string
  availability: keyof typeof availabilityFilters | ''
  status: keyof typeof calendarStatuses | ''
  visit: keyof typeof visitTypes | ''
}

function option<T extends Record<string, string>>(options: T, value: unknown) {
  return typeof value === 'string' && Object.hasOwn(options, value) ? value as Extract<keyof T, string> : '' as const
}

export function readCalendar(params: SearchParams, today = manilaDate()): CalendarQuery {
  const { from, to } = params
  const range = typeof from === 'string' && typeof to === 'string' && !calendarRangeError(from, to) ? { from, to } : undefined
  return {
    date: range?.from ?? (isCalendarDate(params.date) ? params.date : today),
    range,
    view: option(calendarViews, params.view) || 'week',
    category: option(facilityCategories, params.category),
    facility: facilityId(params.facility)?.toString() ?? '',
    availability: option(availabilityFilters, params.availability),
    status: option(calendarStatuses, params.status),
    visit: visitType(params.visit) ?? '',
  }
}

export function calendarHref(query: CalendarQuery) {
  const params = new URLSearchParams(query.range ?? { date: query.date })
  if (query.view !== 'week') params.set('view', query.view)
  for (const key of Object.keys(defaultCalendarFilters) as (keyof typeof defaultCalendarFilters)[]) {
    if (query[key]) params.set(key, query[key])
  }
  return `${calendarPath}?${params}`
}

type DateSelection = Pick<CalendarQuery, 'date' | 'view' | 'range'>

export function calendarBounds({ date, view, range }: DateSelection) {
  if (range) return { start: range.from, end: range.to, until: dateOffset(range.to, 1) }
  const first = view === 'month' ? firstOfMonth(date) : view === 'week' ? dateOffset(date, -((weekday(date) + 6) % 7)) : date
  const last = view === 'month' ? dateOffset(firstOfMonth(dateOffset(first, 32)), -1) : dateOffset(first, view === 'week' ? 6 : 0)
  const start = first < calendarMin ? calendarMin : first
  const end = last > calendarMax ? calendarMax : last
  return { start, end, until: dateOffset(end, 1) }
}

export function calendarPeriod(selection: DateSelection) {
  const { start, end, until } = calendarBounds(selection)
  const days = Array.from({ length: spanDays(start, end) }, (_, index) => dateOffset(start, index))
  return { start, end, until, days }
}

export function shiftCalendar(selection: DateSelection, direction: -1 | 1) {
  const { start, until } = calendarBounds(selection)
  const shifted = selection.view === 'month' ? direction < 0 ? firstOfMonth(dateOffset(start, -1)) : until
    : dateOffset(selection.date, direction * (selection.view === 'week' ? 7 : 1))
  if (shifted < calendarMin) return calendarMin
  if (shifted > calendarMax) return calendarMax
  return shifted
}

export function shiftCalendarSelection(selection: DateSelection, direction: -1 | 1): Pick<CalendarQuery, 'date' | 'range'> | null {
  const { range } = selection
  if (!range) {
    const date = shiftCalendar(selection, direction)
    return date === selection.date ? null : { date }
  }
  const offset = direction * spanDays(range.from, range.to)
  const from = dateOffset(range.from, offset)
  const to = dateOffset(range.to, offset)
  return calendarRangeError(from, to) ? null : { date: from, range: { from, to } }
}

type Interval = { start: number; end: number }
export type SlotAvailability = keyof typeof availabilityLabels
export type ScheduleRate = { unit: string; from: Date; until: Date | null }

export function slotAvailability(day: string, facility: { operationalStatus: string; capacity: number | null }, rates: ScheduleRate[], holds: Interval[],
  conditions: { from: string; to: string; restricted: boolean }[] = []): SlotAvailability {
  if (facility.operationalStatus === 'maintenance') return 'maintenance'
  if (facility.operationalStatus === 'inactive') return 'inactive'
  if (facility.operationalStatus !== 'active' || !facility.capacity) return 'unavailable'
  const slots = (Object.keys(visitTypes) as (keyof typeof visitTypes)[]).flatMap(type => {
    const slot = visitWindow(type, day)
    if (!slot || !rates.some(rate => normalizeRate(rate.unit) === type && rate.from <= slot.start && (!rate.until || rate.until > slot.start))) return []
    const restricted = conditions.some(condition => condition.restricted && condition.from <= slot.departure && condition.to >= day)
    return [{ restricted, held: holds.some(hold => hold.start < +slot.end && hold.end > +slot.start) }]
  })
  if (!slots.length) return 'unavailable'
  if (slots.every(slot => slot.restricted)) return 'unavailable'
  if (slots.every(slot => slot.held) && slots.every(slot => !slot.restricted)) return 'full'
  if (slots.every(slot => slot.restricted || slot.held)) return 'unavailable'
  return slots.some(slot => slot.restricted || slot.held) ? 'partial' : 'available'
}

export function periodAvailability(slots: SlotAvailability[]): SlotAvailability {
  const bookable = slots.filter(status => status !== 'unavailable')
  if (!bookable.length) return 'unavailable'
  if (bookable.every(status => status === bookable[0]) && (bookable[0] !== 'available' || bookable.length === slots.length)) return bookable[0]
  return 'partial'
}

export function layoutBookings<T extends Interval>(bookings: T[], start: number, end: number) {
  const lanes: number[] = []
  return bookings.filter(booking => booking.start < end && booking.end > start)
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .map(booking => {
      const free = lanes.findIndex(previousEnd => previousEnd <= booking.start)
      const lane = free === -1 ? lanes.length : free
      lanes[lane] = booking.end
      const left = (Math.max(start, booking.start) - start) * 100 / (end - start)
      const width = (Math.min(end, booking.end) - Math.max(start, booking.start)) * 100 / (end - start)
      return { booking, left, width, lane }
    })
}
