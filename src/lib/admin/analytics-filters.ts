import { dateLabel, dateOffset, manilaDate, rangeError, type SearchParams } from './report-filters'
import { facilityCategories, visitTypes } from '@/lib/customer/facility-options'

export const analyticsPath = '/admin/analytics'
export const analyticsTabs = { overview: 'Overview', tourists: 'Tourist Analytics', reports: 'Reports' } as const
export const analyticsRanges = { today: 'Today', week: 'Last 7 Days', thirty: 'Last 30 Days', month: 'This Month', custom: 'Custom Range' } as const
export const analyticsReports = {
  reservations: 'Reservation Report', revenue: 'Revenue Report', tourists: 'Tourist Analytics Report', facilities: 'Facility Utilization Report',
} as const
export const analyticsChannels = { online: 'Online', walk_in: 'Walk-in' } as const
export type AnalyticsQuery = {
  tab: keyof typeof analyticsTabs; report: keyof typeof analyticsReports; range: keyof typeof analyticsRanges;
  start: string; end: string; visit: keyof typeof visitTypes | ''; category: keyof typeof facilityCategories | '';
  channel: keyof typeof analyticsChannels | '';
}

function readKey<T extends object, D extends string>(map: T, value: unknown, fallback: D) {
  return typeof value === 'string' && Object.hasOwn(map, value) ? value as Extract<keyof T, string> : fallback
}

export const spanDays = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1

export function analyticsRangeError(start: unknown, end: unknown) {
  const invalid = rangeError(start, end)
  if (invalid) return invalid
  if ((end as string) >= '9999-01-01') return 'Enter an end date before the year 9999.'
  if (spanDays(start as string, end as string) > 1096) return 'Choose a range of up to three years.'
  return ''
}

export function readAnalyticsQuery(params: SearchParams, today = manilaDate()): AnalyticsQuery {
  let range = readKey(analyticsRanges, params.range, 'thirty')
  let start = today
  let end = today
  if (range === 'custom' && !analyticsRangeError(params.start, params.end)) {
    start = params.start as string
    end = params.end as string
  } else {
    if (range === 'custom') range = 'thirty'
    if (range === 'week') start = dateOffset(today, -6)
    if (range === 'thirty') start = dateOffset(today, -29)
    if (range === 'month') {
      start = today.slice(0, 7) + '-01'
      end = dateOffset(dateOffset(start, 32).slice(0, 7) + '-01', -1)
    }
  }
  return {
    tab: readKey(analyticsTabs, params.tab, 'overview'), report: readKey(analyticsReports, params.report, 'reservations'),
    range, start, end, visit: readKey(visitTypes, params.visit, ''), category: readKey(facilityCategories, params.category, ''),
    channel: readKey(analyticsChannels, params.channel, ''),
  }
}

export function analyticsHref(query: AnalyticsQuery) {
  const params = new URLSearchParams()
  if (query.tab !== 'overview') params.set('tab', query.tab)
  if (query.tab === 'reports' && query.report !== 'reservations') params.set('report', query.report)
  if (query.range !== 'thirty') params.set('range', query.range)
  if (query.range === 'custom') {
    params.set('start', query.start)
    params.set('end', query.end)
  }
  for (const key of ['visit', 'category', 'channel'] as const) if (query[key]) params.set(key, query[key])
  return analyticsPath + (params.size ? '?' + params : '')
}

export function analyticsPeriod({ start, end }: Pick<AnalyticsQuery, 'start' | 'end'>) {
  const span = spanDays(start, end)
  const group = span <= 14 ? 'day' : span <= 90 ? 'week' : 'month'
  const previous = dateOffset(start, -span)
  const until = dateOffset(end, 1)
  const buckets: { key: string; label: string }[] = []
  let day = start
  while (day <= end) {
    if (group === 'month') {
      buckets.push({ key: day.slice(0, 7), label: dateLabel(day, { month: 'short', year: '2-digit' }) })
      day = dateOffset(day.slice(0, 7) + '-01', 32).slice(0, 7) + '-01'
    } else {
      buckets.push({ key: day, label: dateLabel(day, { day: 'numeric', month: 'short' }) })
      day = dateOffset(day, group === 'week' ? 7 : 1)
    }
  }
  return { start, end, previous, until, group, buckets }
}

export const analyticsBasis = {
  overview: 'Reservations by booking date · Arrivals by check-in or completed visit date · Collections by payment date · Utilization by scheduled hours',
  tourists: 'Arrivals by check-in or completed visit date',
  reservations: 'Booking date', revenue: 'Payment date for collections · Scheduled visit date for outstanding balances',
  facilities: 'Scheduled booking hours within the selected dates',
}
