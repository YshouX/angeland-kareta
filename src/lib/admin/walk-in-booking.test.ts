import { describe, expect, it } from 'vitest'
import { bookingRateDate, bookingWindowOpen } from '@/lib/customer/booking'
import { visitWindow } from '@/lib/customer/facility-options'
import { walkInCheckInOpen } from './reservation-booking'
import { readWalkInProfile } from './walk-in-booking'

describe('walk-in reservation policy', () => {
  const today = '2026-11-29'
  const noon = new Date(today + 'T12:00:00+08:00')
  const dayTour = visitWindow('day_tour', today)!
  const overnight = visitWindow('overnight', today)!

  it('uses the rate at reception for an open same-day slot and keeps the booked start for future visits', () => {
    expect(bookingWindowOpen(dayTour, 'walk_in', noon)).toBe(true)
    expect(bookingWindowOpen(dayTour, 'online', noon)).toBe(false)
    expect(bookingWindowOpen(dayTour, 'walk_in', dayTour.end)).toBe(false)
    expect(bookingWindowOpen(overnight, 'walk_in', new Date('2026-11-30T08:00:00+08:00'))).toBe(false)
    expect(bookingRateDate(dayTour.start, 'walk_in', noon)).toEqual(noon)
    expect(bookingRateDate(overnight.start, 'walk_in', noon)).toEqual(overnight.start)
  })

  it('requires a confirmed walk-in, a guest count, and an active visit for actual arrivals', () => {
    const booking = { bookingChannel: 'walk_in', reservationStatus: 'confirmed', bookedStartAt: dayTour.start,
      bookedEndAt: dayTour.end, guestCount: 4 }
    expect(walkInCheckInOpen(booking, noon)).toBe(true)
    expect(walkInCheckInOpen({ ...booking, bookedStartAt: overnight.start }, noon)).toBe(false)
    expect(walkInCheckInOpen({ ...booking, reservationStatus: 'pending' }, noon)).toBe(false)
    expect(walkInCheckInOpen({ ...booking, bookingChannel: 'online' }, noon)).toBe(false)
    expect(walkInCheckInOpen(booking, dayTour.end)).toBe(false)
  })

  it('validates contact and origin without requiring a guest birth date or sign-in account', () => {
    const form = new FormData()
    for (const [key, value] of Object.entries({ firstName: 'Sample', lastName: 'Guest', contactNumber: '09170000001', originLocation: '1' })) {
      form.set(key, value)
    }
    expect(readWalkInProfile(form)).toMatchObject({ firstName: 'Sample', contactNumber: '09170000001', dateOfBirth: '' })
    form.set('contactNumber', 'not a phone')
    expect(() => readWalkInProfile(form)).toThrow('valid contact number')
  })
})
