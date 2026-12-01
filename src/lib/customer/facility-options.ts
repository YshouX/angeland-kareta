import { dateOffset, validDate } from '@/lib/admin/report-filters'

export const facilityCategories = {
  rooms: 'Rooms & Huts',
  cottages: 'Day Tour Cottages',
  camping: 'Camping',
  events: 'Pavilions & Events',
  other: 'Other Facilities',
} as const
export type FacilityCategory = keyof typeof facilityCategories

export const visitTypes = {
  day_tour: { label: 'Day Tour', arrival: '6:00 AM', departure: '5:00 PM', start: '06:00', end: '17:00', nights: 0 },
  overnight: { label: 'Overnight', arrival: '2:00 PM', departure: '12:00 noon', start: '14:00', end: '12:00', nights: 1 },
} as const
export type VisitType = keyof typeof visitTypes
export type FacilityRate = { type: VisitType; price: string | null }
export type FacilityImage = { url: string; alt: string; optimize?: boolean; isCover?: boolean; fit?: 'contain' }
export type ListedFacility = {
  id: string
  name: string
  category: FacilityCategory
  minimumCapacity: number | null
  capacity: number | null
  operationalStatus: string
  rates: FacilityRate[]
  photos: FacilityImage[]
}
export type FacilityDetails = ListedFacility & {
  description: string | null
  inclusions: string[]
  resortAccess: string[]
}

export function visitType(value: unknown): VisitType | undefined {
  return value === 'day_tour' || value === 'overnight' ? value : undefined
}

export function paxCount(value: unknown) {
  if (typeof value === 'string' && /^\d{1,10}$/.test(value)) value = Number(value)
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 2147483647 ? value : undefined
}

export function facilityCapacityLabel(minimum: number | null, maximum: number | null, fallback = 'Capacity unavailable') {
  if (!maximum) return fallback
  if (!minimum) return `Up to ${maximum} Pax`
  return minimum === maximum ? `${maximum} Pax` : `${minimum}\u2013${maximum} Pax`
}

export function facilityId(value: unknown) {
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= BigInt('9223372036854775807')
    ? BigInt(value) : undefined
}

export function visitWindow(type: VisitType, day: unknown, checkout?: unknown) {
  if (!validDate(day) || day === '9999-12-31') return null
  const schedule = visitTypes[type]
  const departure = checkout === undefined ? dateOffset(day, schedule.nights) : checkout
  if (!validDate(departure) || (type === 'overnight' ? departure <= day : departure !== day)) return null
  const nights = Math.round((Date.parse(departure) - Date.parse(day)) / 86_400_000)
  return {
    departure, nights,
    start: new Date(`${day}T${schedule.start}:00+08:00`),
    end: new Date(`${departure}T${schedule.end}:00+08:00`),
  }
}

export const facilityBase = '/customer/facilities'

export function catalogHref(category: FacilityCategory) {
  return `${facilityBase}?category=${category}`
}
