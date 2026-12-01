import { describe, expect, it } from 'vitest'
import { calendarHref, calendarPeriod, calendarRangeError, readCalendar, shiftCalendar, shiftCalendarSelection, slotAvailability, periodAvailability, layoutBookings } from './facility-schedule'
import { visitWindow } from '@/lib/customer/facility-options'

const day = '2026-11-24'
const dayTour = visitWindow('day_tour', day)!
const overnight = visitWindow('overnight', day)!
const rates = [
  { unit: 'day_tour', from: new Date('2026-01-01'), until: null },
  { unit: 'overnight', from: new Date('2026-01-01'), until: null },
]
const facility = { operationalStatus: 'active', capacity: 6 }
const hold = (start: Date, end: Date) => ({ start: +start, end: +end })

describe('facility scheduling', () => {
  it('starts weeks on Monday and navigates months and leap days', () => {
    const query = readCalendar({ date: day, view: 'invalid', status: ['pending'], visit: 'all', facility: 'bad' }, day)
    expect(query).toMatchObject({ date: day, view: 'week', status: '', visit: '', facility: '' })
    expect(calendarPeriod(query)).toMatchObject({ start: '2026-11-23', until: '2026-11-30' })
    expect(calendarPeriod({ date: '2028-02-14', view: 'month' }).days).toHaveLength(29)
    expect(shiftCalendar({ date: '2028-02-29', view: 'month' }, 1)).toBe('2028-03-01')
    expect(shiftCalendar({ date: '2028-02-29', view: 'day' }, 1)).toBe('2028-03-01')
  })

  it('uses both inclusive endpoints across months and years even with a preset view in the URL', () => {
    const query = readCalendar({ from: '2026-12-28', to: '2027-01-03', view: 'day', status: 'confirmed' }, day)
    expect(calendarPeriod(query)).toMatchObject({ start: '2026-12-28', end: '2027-01-03', until: '2027-01-04' })
    expect(calendarPeriod(query).days).toHaveLength(7)
    expect(calendarHref(query)).toBe('/admin/availability?from=2026-12-28&to=2027-01-03&view=day&status=confirmed')
    expect(shiftCalendarSelection(query, 1)).toEqual({ date: '2027-01-04', range: { from: '2027-01-04', to: '2027-01-10' } })
    expect(calendarPeriod(readCalendar({ from: day, to: day }, day)).days).toEqual([day])
    expect(calendarPeriod(readCalendar({ from: '2026-01-01', to: '2027-02-01' }, day)).days).toHaveLength(397)
  })

  it('rejects malformed, reversed and oversized ranges before building the timeline', () => {
    expect(calendarRangeError(day, undefined)).toBeTruthy()
    expect(calendarRangeError(day, '2026-11-23')).toBeTruthy()
    expect(calendarRangeError(day, '2026-11-31')).toBeTruthy()
    expect(calendarRangeError(day, '2030-01-01')).toBeTruthy()
    expect(readCalendar({ date: day, from: day, to: '2030-01-01' }).range).toBeUndefined()
    const upper = readCalendar({ from: '9998-12-30', to: '9998-12-31' }, day)
    expect(shiftCalendarSelection(upper, 1)).toBeNull()
  })

  it('checks every eligible visit window and treats the checkout boundary as exclusive', () => {
    expect(slotAvailability(day, facility, rates, [])).toBe('available')
    expect(slotAvailability(day, facility, rates, [hold(new Date('2026-11-24T08:00:00+08:00'), new Date('2026-11-24T14:00:00+08:00'))])).toBe('partial')
    expect(slotAvailability(day, facility, rates, [hold(dayTour.start, dayTour.end)])).toBe('full')
    expect(slotAvailability(day, facility, rates, [hold(overnight.end, new Date(+overnight.end + 3_600_000))])).toBe('available')
    expect(slotAvailability(day, facility, rates, [hold(new Date('2026-11-25T01:00:00+08:00'), overnight.end)])).toBe('partial')
  })

  it('keeps facilities with no bookable rates or capacity out of open inventory', () => {
    const expired = rates.map(rate => ({ ...rate, until: dayTour.start }))
    expect(slotAvailability(day, facility, expired, [])).toBe('unavailable')
    expect(slotAvailability(day, { ...facility, capacity: null }, rates, [])).toBe('unavailable')
    expect(slotAvailability(day, { ...facility, operationalStatus: 'maintenance' }, rates, [])).toBe('maintenance')
    expect(slotAvailability(day, { ...facility, operationalStatus: 'inactive' }, rates, [])).toBe('inactive')
    expect(periodAvailability(['full', 'available', 'unavailable'])).toBe('partial')
    expect(periodAvailability(['full', 'unavailable'])).toBe('full')
    expect(periodAvailability(['available', 'unavailable'])).toBe('partial')
  })

  it('clips multi-day ranges and stacks genuinely overlapping blocks', () => {
    const blocks = layoutBookings([{ start: -4, end: 8 }, { start: 4, end: 15 }, { start: 8, end: 20 }, { start: 20, end: 30 }], 0, 20)
    expect(blocks).toEqual([
      { booking: { start: -4, end: 8 }, left: 0, width: 40, lane: 0 },
      { booking: { start: 4, end: 15 }, left: 20, width: 55, lane: 1 },
      { booking: { start: 8, end: 20 }, left: 40, width: 60, lane: 0 },
    ])
  })
})
