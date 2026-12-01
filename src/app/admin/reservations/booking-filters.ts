import { categories, rangeError, statuses, type Filters, type ReportRange, type SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'

type DashboardScope = Filters & Pick<ReportRange, 'start' | 'end'>
export type BookingFilters = { status: 'pending' | 'history' | 'all'; q: string; page: number; customer?: string; dashboard?: DashboardScope; channel?: 'online' | 'walk_in' }
const referenceText = (value: unknown) => typeof value === 'string' ? value.replaceAll('\0', '').trim().slice(0, 50) : ''

function readDashboardScope(query: SearchParams): DashboardScope | undefined {
  const { start, end, reportStatus, facility } = query
  if (typeof start !== 'string' || typeof end !== 'string' || rangeError(start, end)) return
  return {
    start, end, basis: query.basis === 'booking' ? 'booking' : 'visit',
    status: typeof reportStatus === 'string' && Object.hasOwn(statuses, reportStatus) ? reportStatus as keyof typeof statuses : 'all',
    facility: typeof facility === 'string' && (
      (facility.startsWith('category:') && Object.hasOwn(categories, facility.slice(9))) ||
      (facility.startsWith('facility:') && facilityId(facility.slice(9)))
    ) ? facility : 'all',
  }
}

export function readBookingFilters(query: SearchParams): BookingFilters {
  const customer = facilityId(query.customer)?.toString()
  const dashboard = readDashboardScope(query)
  return {
    status: query.status === 'all' && (customer || dashboard) ? 'all' : query.status === 'history' ? 'history' : 'pending',
    q: referenceText(query.q),
    page: typeof query.page === 'string' && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1,
    ...(customer && { customer }),
    ...(dashboard && { dashboard }),
    ...((query.channel === 'online' || query.channel === 'walk_in') && { channel: query.channel }),
  }
}

export function dashboardBookingFilters(filters: Filters, range: ReportRange): BookingFilters {
  return { status: 'all', q: '', page: 1, dashboard: { ...filters, start: range.start, end: range.end } }
}

export function bookingUrl(filters: BookingFilters, saved?: 'confirmed' | 'rejected') {
  const query = new URLSearchParams()
  if (filters.status === 'history' || (filters.status === 'all' && (filters.customer || filters.dashboard))) query.set('status', filters.status)
  if (filters.customer && facilityId(filters.customer)) query.set('customer', filters.customer)
  if (filters.channel) query.set('channel', filters.channel)
  const reference = referenceText(filters.q)
  if (reference) query.set('q', reference)
  if (filters.page > 1) query.set('page', String(filters.page))
  if (filters.dashboard) {
    const { start, end, basis, status, facility } = filters.dashboard
    query.set('start', start)
    query.set('end', end)
    if (basis === 'booking') query.set('basis', basis)
    if (status !== 'all') query.set('reportStatus', status)
    if (facility !== 'all') query.set('facility', facility)
  }
  if (saved) query.set('saved', saved)
  return '/admin/reservations' + (query.size ? '?' + query : '')
}

export function bookingDetailsUrl(filters: BookingFilters, id: string) {
  const url = bookingUrl(filters)
  return url + (url.includes('?') ? '&' : '?') + 'details=' + encodeURIComponent(id)
}
