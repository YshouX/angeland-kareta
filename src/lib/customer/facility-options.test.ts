import { describe, expect, it } from 'vitest'
import { catalogHref, facilityCapacityLabel, facilityId, paxCount, visitWindow } from './facility-options'

describe('Customer facility options', () => {
  it('uses Manila check-in and check-out times across month boundaries', () => {
    const overnight = visitWindow('overnight', '2028-02-29')
    expect(overnight?.departure).toBe('2028-03-01')
    expect(overnight?.start.toISOString()).toBe('2028-02-29T06:00:00.000Z')
    expect(overnight?.end.toISOString()).toBe('2028-03-01T04:00:00.000Z')
    const dayTour = visitWindow('day_tour', '2028-02-29')
    expect(dayTour?.departure).toBe('2028-02-29')
    expect(dayTour?.start.toISOString()).toBe('2028-02-28T22:00:00.000Z')
    expect(dayTour?.end.toISOString()).toBe('2028-02-29T09:00:00.000Z')
  })

  it('rejects malformed dates, database IDs, and party sizes', () => {
    expect(visitWindow('overnight', '2027-02-29')).toBeNull()
    expect(visitWindow('overnight', '9999-12-31')).toBeNull()
    expect(facilityId('9223372036854775807')).toBe(BigInt('9223372036854775807'))
    expect(facilityId('9223372036854775808')).toBeUndefined()
    expect(facilityId('001')).toBeUndefined()
    expect(paxCount('2.5')).toBeUndefined()
    expect(paxCount('9999999999')).toBeUndefined()
    expect(paxCount('8')).toBe(8)
  })

  it('supports overnight arrival and checkout across calendar years', () => {
    const window = visitWindow('overnight', '2026-12-30', '2027-01-02')
    expect(window?.nights).toBe(3)
    expect(window?.start.toISOString()).toBe('2026-12-30T06:00:00.000Z')
    expect(window?.end.toISOString()).toBe('2027-01-02T04:00:00.000Z')
    expect(visitWindow('overnight', '2026-12-30', '2026-12-30')).toBeNull()
    expect(visitWindow('day_tour', '2026-12-30', '2026-12-31')).toBeNull()
  })

  it('links back to the facility category', () => {
    expect(catalogHref('camping')).toBe('/customer/facilities?category=camping')
  })

  it('formats confirmed Pax ranges without inventing a minimum', () => {
    expect(facilityCapacityLabel(4, 6)).toBe('4–6 Pax')
    expect(facilityCapacityLabel(6, 6)).toBe('6 Pax')
    expect(facilityCapacityLabel(null, 6)).toBe('Up to 6 Pax')
    expect(facilityCapacityLabel(null, null)).toBe('Capacity unavailable')
  })
})
