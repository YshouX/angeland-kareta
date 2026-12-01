import { visitWindow, type VisitType } from './facility-options'

export type VisitDates = { from: string; to: string }
export type DayAvailability = { tone: 'available' | 'booked' | 'uncertain'; disabled: boolean; role?: 'arrival' | 'checkout'; reason?: string }
export type VisitEstimate = { rate: number | null; total: number | null; available: boolean; advisories: string[];
  reason?: string; checkoutBookedForArrival?: boolean }
export type CalendarAvailability = { days: Record<string, DayAvailability>; estimate: VisitEstimate | null; advisories: string[] }

export function defaultVisitDates(type: VisitType, arrival: string): VisitDates {
  const window = visitWindow(type, arrival)
  return window ? { from: arrival, to: window.departure } : { from: '', to: '' }
}

export function visitDuration(type: VisitType, nights: number) {
  return type === 'day_tour' ? '1 day' : (nights + 1) + ' days, ' + nights + (nights === 1 ? ' night' : ' nights')
}
