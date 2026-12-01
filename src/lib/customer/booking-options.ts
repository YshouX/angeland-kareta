import { amountInCents } from './payment-options'
import type { VisitType } from './facility-options'

export const guestCategories = {
  adult: 'Adults (16+)',
  teen: 'Teens (10–15)',
  child: 'Children (9 and under)',
  senior: 'Senior citizens and PWDs',
  creator: 'Content creators',
} as const
export const onlineBookingPolicy = 'A reservation is confirmed after staff verify the required down payment and approve the visit. Pending requests do not hold facilities. Guests claiming a discounted rate must show eligibility at check-in where required.'

export const minimumBookingPayment = 50_000
export type BookingSelection = { facility: string; type: VisitType; date: string; checkout?: string }
export type ChargeLine = { label: string; quantity: number; unitCents: number }
export type BookingCharges = { entrance: ChargeLine[]; addons: ChargeLine[]; depositCents: number; facilityOnly?: boolean; nights?: number }
export type BookingQuote = { rate: number; total: number; depositCents: number; token: string; policy: string }

export function bookingPaymentAmount(quote: Pick<BookingQuote, 'total' | 'depositCents'>, option: unknown, value: unknown) {
  if (option === 'full') return BigInt(quote.total)
  if (option !== 'down' || quote.total <= quote.depositCents) return null
  const amount = amountInCents(value)
  return amount !== null && amount >= BigInt(quote.depositCents) && amount <= BigInt(quote.total) ? amount : null
}

export const chargeTotal = (lines: ChargeLine[]) => lines.reduce((sum, line) => sum + line.quantity * line.unitCents, 0)

export function bookingHref(id: string, type?: VisitType, date?: string) {
  const query = new URLSearchParams({ facility: id })
  if (type) query.set('visit', type)
  if (date) query.set('date', date)
  return '/customer/facilities/book?' + query
}

export function recordedBookingCharges(value: unknown): BookingCharges | null {
  if (!value || typeof value !== 'object' || !('entrance' in value) || !('addons' in value) || !('depositCents' in value)) return null
  const validLines = (lines: unknown): lines is ChargeLine[] => Array.isArray(lines) && lines.every(line =>
    line && typeof line.label === 'string' && Number.isSafeInteger(line.quantity) && line.quantity > 0 &&
    Number.isSafeInteger(line.unitCents) && line.unitCents >= 0)
  if (!validLines(value.entrance) || !validLines(value.addons) || typeof value.depositCents !== 'number' ||
      !Number.isSafeInteger(value.depositCents) || value.depositCents <= 0) return null
  return { entrance: value.entrance, addons: value.addons, depositCents: value.depositCents, facilityOnly: 'facilityOnly' in value && value.facilityOnly === true,
    nights: 'nights' in value && typeof value.nights === 'number' && Number.isSafeInteger(value.nights) && value.nights >= 0 ? value.nights : undefined }
}
