import { describe, expect, it } from 'vitest'
import { defaultFilters, facilityIds, manilaDate, rangeError, readReportParams, reportHref, type ReportFacility } from './report-filters'
import { trendBuckets } from './report'
import { facilityCategory } from '../facility-category'
import { reportMoney } from './report-money'

const facilities: ReportFacility[] = [{ id: '9007199254740993', name: 'Pavilion', type: 'pavilion', category: 'events' }]

describe('Manila reporting dates', () => {
  it('changes the reporting date at midnight in Manila', () => {
    expect(manilaDate(new Date('2026-11-19T15:59:59Z'))).toBe('2026-11-19')
    expect(manilaDate(new Date('2026-11-19T16:00:00Z'))).toBe('2026-11-20')
  })

  it('includes exactly seven dates and the complete local calendar month', () => {
    expect(readReportParams({ range: 'week' }, '2028-03-02').range).toEqual({ preset: 'week', start: '2028-02-25', end: '2028-03-02' })
    expect(readReportParams({ range: 'month' }, '2028-02-15').range).toEqual({ preset: 'month', start: '2028-02-01', end: '2028-02-29' })
  })

  it('rejects invalid and reversed custom dates', () => {
    expect(rangeError('2026-02-30', '2026-03-01')).toMatch(/valid/)
    expect(rangeError('2026-03-02', '2026-03-01')).toMatch(/before/)
    expect(readReportParams({ range: 'custom', start: '2026-03-02', end: '2026-03-01' }, '2026-03-03').range.preset).toBe('today')
  })

  it('accounts for each bucket, including days with no reservations', () => {
    const { range } = readReportParams({ range: 'week' }, '2026-03-03')
    const { width, trend } = trendBuckets(range, { 0: 2, 6: 4 })
    expect(width).toBe(1)
    expect(trend.map(item => item.count)).toEqual([2, 0, 0, 0, 0, 0, 4])
  })

  it('uses Manila local time buckets on a single date', () => {
    const { range } = readReportParams({}, '2026-03-03')
    const { trend } = trendBuckets(range, { 4: 2, 11: 1 })
    expect(trend).toHaveLength(12)
    expect(trend[4]).toEqual({ label: '08:00', count: 2 })
    expect(trend[11]).toEqual({ label: '22:00', count: 1 })
  })
})

describe('report URL validation', () => {
  it('ignores unexpected statuses, duplicate parameters, and unknown facility IDs', () => {
    expect(readReportParams({ status: 'constructor', basis: ['visit', 'booking'], facility: 'facility:unknown' }).filters).toEqual(defaultFilters)
    expect(facilityIds('category:events', facilities)).toEqual(['9007199254740993'])
    expect(facilityIds('facility:9007199254740993', facilities)).toEqual(['9007199254740993'])
  })

  it('keeps the date range when filter values are reset', () => {
    const filters = { basis: 'booking', status: 'confirmed', facility: 'category:rooms' } as const
    const href = reportHref(filters, 'custom', '2026-11-11', '2026-11-20')
    const params = Object.fromEntries(new URL(href, 'https://example.test').searchParams)
    const applied = readReportParams(params)
    expect(applied.filters).toEqual(filters)
    expect(reportHref(defaultFilters, applied.range.preset, applied.range.start, applied.range.end))
      .toBe('/admin?range=custom&start=2026-11-11&end=2026-11-20')
  })
})

it('maps observed fixture types and leaves unknown types unclassified', () => {
  expect(facilityCategory('hut')).toBe('rooms')
  expect(facilityCategory('cottage')).toBe('cottages')
  expect(facilityCategory('Day_Tour_Cottage')).toBe('cottages')
  expect(facilityCategory('future facility type')).toBeNull()
})

it('keeps all stored statuses distinct and uses checked_out for Completed', () => {
  for (const status of ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show']) {
    expect(readReportParams({ status }).filters.status).toBe(status)
  }
  expect(readReportParams({ status: 'completed' }).filters.status).toBe('all')
})

it('formats exact large decimal amounts and preserves currency', () => {
  expect(reportMoney('PHP', '9007199254740993.05')).toBe('₱\u202f9,007,199,254,740,993.05')
  expect(reportMoney('USD', '15.20')).toBe('USD\u202f15.20')
})
