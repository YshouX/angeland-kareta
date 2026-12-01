export const categories = { rooms: 'Rooms & Huts', cottages: 'Day Tour Cottages', events: 'Pavilions', camping: 'Tents' } as const
export const statuses = { confirmed: 'Confirmed', pending: 'Pending', checked_in: 'Checked In', checked_out: 'Completed', cancelled: 'Cancelled', no_show: 'No Show', rejected: 'Rejected' } as const
export type ReportFacility = { id: string; name: string; type: string; category: keyof typeof categories | null }
export const defaultFilters = { basis: 'visit', status: 'all', facility: 'all' } as const
export type Filters = {
  basis: 'visit' | 'booking'
  status: keyof typeof statuses | 'all'
  facility: string
}
export type ReportRange = { preset: 'today' | 'week' | 'month' | 'custom'; start: string; end: string }
export type SearchParams = Record<string, string | string[] | undefined>
export const manila = 'Asia/Manila'

const localDate = new Intl.DateTimeFormat('sv-SE', { timeZone: manila, year: 'numeric', month: '2-digit', day: '2-digit' })
export const manilaDate = (date = new Date()) => localDate.format(date)
const iso = (date: Date) => date.toISOString().slice(0, 10)
const dateObject = (date: string) => new Date(date + 'T12:00:00Z')

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: manila }).format(dateObject(date))
}

export function dateOffset(date: string, days: number) {
  const value = dateObject(date)
  value.setUTCDate(value.getUTCDate() + days)
  return iso(value)
}

export function validDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false
  const value = dateObject(date)
  return Number.isFinite(+value) && iso(value) === date
}

export function rangeError(start: unknown, end: unknown) {
  if (!validDate(start) || !validDate(end)) return 'Enter a valid start and end date.'
  if (start > end) return 'Start date must be on or before end date.'
  return ''
}

export function facilityIds(selection: string, facilities: ReportFacility[]) {
  if (selection === 'all') return null
  return facilities.filter(facility => selection === 'facility:' + facility.id || selection === 'category:' + facility.category).map(facility => facility.id)
}

export function facilityLabel(selection: string, facilities: ReportFacility[]) {
  const [kind, key] = selection.split(':')
  if (kind === 'category' && Object.hasOwn(categories, key)) return categories[key as keyof typeof categories]
  return facilities.find(facility => selection === 'facility:' + facility.id)?.name ?? 'All Facilities'
}

export function readReportParams(params: SearchParams, today = manilaDate(), facilities: ReportFacility[] = []): { filters: Filters; range: ReportRange } {
  const facility = typeof params.facility === 'string' ? params.facility : 'all'
  const category = facility.startsWith('category:') && Object.hasOwn(categories, facility.slice(9))
  const filters: Filters = {
    basis: params.basis === 'booking' ? 'booking' : 'visit',
    status: typeof params.status === 'string' && Object.hasOwn(statuses, params.status) ? params.status as keyof typeof statuses : 'all',
    facility: category || facilityIds(facility, facilities)?.length ? facility : 'all',
  }
  const { range, start, end } = params
  if (range === 'custom' && typeof start === 'string' && typeof end === 'string' && !rangeError(start, end)) {
    return { filters, range: { preset: range, start, end } }
  }
  if (range === 'week') return { filters, range: { preset: range, start: dateOffset(today, -6), end: today } }
  if (range === 'month') {
    const first = today.slice(0, 7) + '-01'
    const next = dateObject(first)
    next.setUTCMonth(next.getUTCMonth() + 1)
    return { filters, range: { preset: range, start: first, end: dateOffset(iso(next), -1) } }
  }
  return { filters, range: { preset: 'today', start: today, end: today } }
}

export function reportHref(filters: Filters, preset: ReportRange['preset'], start?: string, end?: string) {
  const params = new URLSearchParams()
  if (preset !== 'today') params.set('range', preset)
  if (preset === 'custom' && start && end) {
    params.set('start', start)
    params.set('end', end)
  }
  if (filters.basis !== defaultFilters.basis) params.set('basis', filters.basis)
  if (filters.status !== defaultFilters.status) params.set('status', filters.status)
  if (filters.facility !== defaultFilters.facility) params.set('facility', filters.facility)
  const query = params.toString()
  return '/admin' + (query ? '?' + query : '')
}

export const basisLabel = (basis: Filters['basis']) => basis === 'booking' ? 'Booking Date' : 'Visit Date'
const dateRange = new Intl.DateTimeFormat('en-GB', { timeZone: manila, day: 'numeric', month: 'short', year: 'numeric' })
export const rangeLabel = ({ start, end }: ReportRange) => dateRange.formatRange(dateObject(start), dateObject(end))
