import { dateOffset, manila, manilaDate, statuses, validDate, type SearchParams } from '@/lib/admin/report-filters'
import { visitType, visitTypes, visitWindow, type VisitType } from './facility-options'

export const reservationsPath = '/customer/reservations'
export function bookingChannelLabel(value: string) {
  const label = value.replace(/[ _]+/g, ' ').trim()
  return /^walk[ -]?in$/i.test(label) ? 'Walk-in' : label.charAt(0).toUpperCase() + label.slice(1)
}
export const reservationTabs = { current: 'Current', history: 'History', requests: 'Requests' } as const
export const reservationStatuses = { current: ['pending', 'confirmed', 'checked_in'], history: ['checked_out', 'cancelled', 'no_show', 'rejected'] } as const
export type ReservationTab = keyof typeof reservationTabs
export type ReservationStatus = keyof typeof statuses
export const requestLabels = { change: 'Change', extension: 'Extension', cancellation: 'Cancellation' } as const
export type RequestType = keyof typeof requestLabels
export type ReservationFilters = {
  tab: ReservationTab
  q: string
  status: ReservationStatus | ''
  visit: VisitType | ''
  from: string
  to: string
  page: number
}
export const emptyFilters: ReservationFilters = { tab: 'current', q: '', status: '', visit: '', from: '', to: '', page: 1 }

export function readReservationFilters(params: SearchParams): ReservationFilters {
  const tab = params.tab === 'history' || params.tab === 'requests' ? params.tab : 'current'
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100).replaceAll('\0', '') : ''
  const page = typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1
  if (tab === 'requests') return { ...emptyFilters, tab, page }
  const status = reservationStatuses[tab].find(status => status === params.status) ?? ''
  const from = validDate(params.from) ? params.from : ''
  const to = from && validDate(params.to) && params.to >= from ? params.to : from
  return { tab, q, status, visit: visitType(params.visit) ?? '', from, to, page }
}

export function reservationQuery(filters: ReservationFilters) {
  const params = new URLSearchParams()
  if (filters.tab !== 'current') params.set('tab', filters.tab)
  if (filters.q) params.set('q', filters.q)
  if (filters.status) params.set('status', filters.status)
  if (filters.visit) params.set('visit', filters.visit)
  if (filters.from) params.set('from', filters.from)
  if (filters.to && filters.to !== filters.from) params.set('to', filters.to)
  if (filters.page > 1) params.set('page', String(filters.page))
  return params
}

export function reservationHref(filters: ReservationFilters, id?: string) {
  const query = reservationQuery(filters)
  return reservationsPath + (id ? '/' + id : '') + (query.size ? '?' + query : '')
}

export const normalizeRate = (unit: string) => unit.trim().toLowerCase().replace(/[\s-]+/g, '_')
const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: manila, day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: manila, hour: 'numeric', minute: '2-digit', hour12: true })
export const dateText = (date: Date) => dateFormat.format(date)
export const timeText = (date: Date) => timeFormat.format(date).toUpperCase().replace(/12:00\s*PM/, '12:00 noon')
export const dateTimeText = (date: Date) => dateText(date) + ' · ' + timeText(date)
export const visitLabel = (type: VisitType | undefined) => type ? visitTypes[type].label : 'Scheduled visit'
export const requestStatusLabel = (status: string) => ({
  pending: 'Pending Review', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled', withdrawn: 'Withdrawn',
})[status] ?? status

export function recordedVisitType(units: string[], start: Date, end: Date) {
  const types = [...new Set(units.map(normalizeRate).map(visitType).filter(Boolean))]
  if (types.length === 1) return types[0]
  const windowDate = manilaDate(start)
  return (Object.keys(visitTypes) as VisitType[]).find(type => {
    const window = visitWindow(type, windowDate)
    return window && +window.start === +start && +window.end === +end
  })
}

export function movedVisit(start: Date, end: Date, day: string) {
  if (!validDate(day) || day === '9999-12-31') return null
  // Shift the stored interval as a single unit, including an already approved extension.
  const originalDay = new Date(manilaDate(start) + 'T00:00:00+08:00')
  const nextDay = new Date(day + 'T00:00:00+08:00')
  const delta = +nextDay - +originalDay
  return { start: new Date(+start + delta), end: new Date(+end + delta) }
}

type Booking = { reservationStatus: string; bookedStartAt: Date; bookedEndAt: Date; createdAt: Date }
export const extensionHourlyRate = 100
export const defaultReservationRequestPolicy = {
  confirmedChangeNoticeHours: 48, confirmedRebookingDays: 30, cancellationNoticeHours: 0, allowConfirmedCancellation: false,
}
const hour = 3_600_000

export function reservationStatusLabel(status: string) {
  if (Object.hasOwn(statuses, status)) return statuses[status as ReservationStatus]
  const words = status.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function requestEligibility(booking: Booking, kind: RequestType, now: Date, pending: RequestType[], rebooked: boolean,
  policy = defaultReservationRequestPolicy) {
  const status = booking.reservationStatus
  if (pending.includes(kind)) return 'A request of this type is already awaiting review.'
  if (kind === 'extension') {
    if (!['confirmed', 'checked_in'].includes(status) || booking.bookedEndAt <= now) return 'Extensions are available for confirmed or ongoing stays before check-out.'
    if (pending.includes('change') || pending.includes('cancellation')) return 'Wait for the open change or cancellation request to be reviewed.'
    return ''
  }
  if (pending.includes('extension')) return 'Wait for the open extension request to be reviewed.'
  if (booking.bookedStartAt <= now || !['pending', 'confirmed'].includes(status)) return 'This reservation is no longer eligible for this request.'
  const notice = +booking.bookedStartAt - +now
  if (kind === 'cancellation') {
    if (status === 'confirmed' && !policy.allowConfirmedCancellation) return 'Confirmed reservations are final for online cancellation. Contact the resort for help.'
    if (notice < policy.cancellationNoticeHours * hour) return `Cancellation requires at least ${policy.cancellationNoticeHours} hours’ notice.`
  }
  if (kind === 'change' && status === 'confirmed') {
    if (rebooked) return 'The free rebooking has already been used. Contact the resort for further changes.'
    if (notice < policy.confirmedChangeNoticeHours * hour) return `Rebooking requires at least ${policy.confirmedChangeNoticeHours} hours’ notice.`
    if (lastRebookingDate(booking, policy) < manilaDate(now)) return `The ${policy.confirmedRebookingDays}-day rebooking window has passed.`
  }
  return ''
}

export const lastRebookingDate = (booking: Booking, policy = defaultReservationRequestPolicy) =>
  dateOffset(manilaDate(booking.createdAt), policy.confirmedRebookingDays)

export function extensionDetails(end: Date, value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,3}$/.test(value)) return null
  const hours = Number(value)
  const requestedEndAt = new Date(+end + hours * hour)
  if (!validDate(manilaDate(requestedEndAt))) return null
  return { requestedEndAt, hours, amount: hours * extensionHourlyRate }
}
