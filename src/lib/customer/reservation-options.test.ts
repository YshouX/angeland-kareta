import { describe, expect, it } from 'vitest'
import { visitWindow } from './facility-options'
import { extensionDetails, lastRebookingDate, movedVisit, readReservationFilters, recordedVisitType, requestEligibility, reservationHref } from './reservation-options'
import { reservationRequestPolicy } from './reservation-policy'

const window = visitWindow('overnight', '2026-11-25')!
const booking = { reservationStatus: 'confirmed', bookedStartAt: window.start, bookedEndAt: window.end, createdAt: new Date('2026-11-01T09:00:00+08:00') }

describe('customer reservation filters', () => {
  it('preserves valid filters through a details URL', () => {
    const filters = readReservationFilters({ tab: 'history', q: ' Balete ', visit: 'day_tour', status: 'no_show', from: '2026-11-04', to: '2026-11-08', page: '2' })
    expect(reservationHref(filters, '42')).toBe('/customer/reservations/42?tab=history&q=Balete&status=no_show&visit=day_tour&from=2026-11-04&to=2026-11-08&page=2')
  })

  it('rejects statuses outside the tab and normalizes invalid ranges', () => {
    const filters = readReservationFilters({ status: 'cancelled', from: '2026-11-04', to: '2026-11-03', page: '-4' })
    expect(filters).toMatchObject({ tab: 'current', status: '', from: '2026-11-04', to: '2026-11-04', page: 1 })
  })
})

describe('customer reservation policies', () => {
  it('preserves recorded times and durations when rebooking a stay with an approved extension', () => {
    const extended = new Date(+window.end + 2 * 3_600_000)
    const moved = movedVisit(window.start, extended, '2026-11-28')!
    expect(moved.start.toISOString()).toBe('2026-11-28T06:00:00.000Z')
    expect(moved.end.toISOString()).toBe('2026-11-29T06:00:00.000Z')
    expect(recordedVisitType(['Overnight', 'add on'], window.start, extended)).toBe('overnight')
  })

  it('enforces the rebooking notice, free rebooking, and original booking window', () => {
    expect(lastRebookingDate(booking)).toBe('2026-12-01')
    expect(requestEligibility(booking, 'change', new Date('2026-11-23T14:00:00+08:00'), [], false)).toBe('')
    expect(requestEligibility(booking, 'change', new Date('2026-11-23T14:01:00+08:00'), [], false)).toMatch(/48 hours/)
    expect(requestEligibility(booking, 'change', new Date('2026-11-22T14:00:00+08:00'), [], true)).toMatch(/already been used/)
  })

  it('allows a pending cancellation and prevents duplicates or post-checkout extensions', () => {
    const now = new Date('2026-11-22T09:00:00+08:00')
    expect(requestEligibility({ ...booking, reservationStatus: 'pending' }, 'cancellation', now, [], false)).toBe('')
    expect(requestEligibility(booking, 'cancellation', now, [], false)).toMatch(/final/)
    expect(requestEligibility(booking, 'extension', now, ['extension'], false)).toMatch(/already awaiting/)
    expect(requestEligibility(booking, 'extension', window.end, [], false)).toMatch(/before check-out/)
  })

  it('honors cancellation and confirmed rebooking settings at their notice boundaries', () => {
    const policy = reservationRequestPolicy({ RESERVATION_ALLOW_CONFIRMED_CANCELLATION: 'true', RESERVATION_CANCELLATION_NOTICE_HOURS: '24',
      RESERVATION_CONFIRMED_CHANGE_NOTICE_HOURS: '12', RESERVATION_CONFIRMED_REBOOKING_DAYS: '45' })
    expect(lastRebookingDate(booking, policy)).toBe('2026-12-16')
    expect(requestEligibility(booking, 'cancellation', new Date('2026-11-24T14:00:00+08:00'), [], false, policy)).toBe('')
    expect(requestEligibility(booking, 'cancellation', new Date('2026-11-24T14:01:00+08:00'), [], false, policy)).toMatch(/24 hours/)
    expect(requestEligibility(booking, 'change', new Date('2026-11-25T02:00:00+08:00'), [], false, policy)).toBe('')
    expect(reservationRequestPolicy({ RESERVATION_CONFIRMED_CHANGE_NOTICE_HOURS: '-3' }).confirmedChangeNoticeHours).toBe(48)
  })

  it('derives extension end and price from the recorded check-out and rejects non-integer inputs', () => {
    expect(extensionDetails(window.end, '2')).toEqual({ requestedEndAt: new Date(+window.end + 7_200_000), hours: 2, amount: 200 })
    expect(extensionDetails(window.end, '2.5')).toBeNull()
  })
})
