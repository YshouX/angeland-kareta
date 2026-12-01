import { describe, expect, it } from 'vitest'
import { analyticsHref, analyticsPeriod, analyticsRangeError, readAnalyticsQuery } from './analytics-filters'
import { analyticsCsv } from './analytics-report'
import { collectionTotals, decimalMoney, displayMoney, moneyCents, utilizationTotals } from './analytics-values'

describe('analytics periods', () => {
  it('derives a Manila month with a range of equal length immediately before it', () => {
    const query = readAnalyticsQuery({ range: 'month' }, '2026-02-15')
    const period = analyticsPeriod(query)
    expect([period.start, period.end, period.previous, period.until]).toEqual(['2026-02-01', '2026-02-28', '2026-01-04', '2026-03-01'])
    expect(period.buckets.map(row => row.key)).toEqual(['2026-02-01', '2026-02-08', '2026-02-15', '2026-02-22'])
  })

  it('validates inputs and preserves the applied scope when switching tabs', () => {
    const query = readAnalyticsQuery({ tab: 'oops', category: ['rooms'], visit: 'overnight', channel: 'walk_in', range: 'custom',
      start: '2026-01-01', end: '2026-12-31' }, '2026-02-15')
    expect(analyticsHref({ ...query, tab: 'reports', report: 'revenue' }))
      .toBe('/admin/analytics?tab=reports&report=revenue&range=custom&start=2026-01-01&end=2026-12-31&visit=overnight&channel=walk_in')
    expect(analyticsPeriod(query).buckets).toHaveLength(12)
    expect(analyticsRangeError('2026-03-01', '2026-02-29')).toMatch(/valid/)
    expect(analyticsRangeError('2020-01-01', '2026-02-01')).toMatch(/three years/)
  })
})

describe('analytics totals and exports', () => {
  it('keeps currencies separate and retains cents beyond numeric precision', () => {
    const columns = { period: '2026-01', previous: false, count: 1 }
    const totals = collectionTotals([
      { ...columns, currency: 'PHP', amount: '9007199254740993.01' }, { ...columns, currency: 'PHP', amount: '0.15' },
      { ...columns, currency: 'USD', amount: '10.25' }, { ...columns, currency: 'PHP', amount: '1.23', previous: true },
    ])
    expect(decimalMoney(totals.get('PHP')!.amount)).toBe('9007199254740993.16')
    expect(totals.get('USD')?.count).toBe(1)
    expect(displayMoney('PHP', moneyCents('-0.09'))).toBe('−₱0.09')
  })

  it('weights occupancy by eligible hours and keeps zero eligible hours unavailable', () => {
    const defaults = { id: '1', name: 'Fixture', reservations: 1, previous: false }
    const total = utilizationTotals([{ ...defaults, booked: 3, available: 4 }, { ...defaults, id: '2', booked: 1, available: 16 }])
    expect(total.percent).toBe(20)
    expect(utilizationTotals([], true).percent).toBeNull()
  })

  it('quotes CSV rows and neutralizes spreadsheet formulas in stored labels', () => {
    const csv = analyticsCsv({ title: 'Report', period: 'Today', basis: 'Visit date', filters: 'All', updated: 'Now',
      tables: [{ title: 'Facility', columns: [{ label: 'Name' }, { label: 'Hours' }], rows: [[' =1+1', '11.00'], ['Hut, "A"', 1]] }] })
    expect(csv).toContain("\"' =1+1\",\"11.00\"")
    expect(csv).toContain('"Hut, ""A""","1"')
    expect(csv.charCodeAt(0)).toBe(0xfeff)
  })
})
