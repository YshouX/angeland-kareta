import { describe, expect, it } from 'vitest'
import { FacilityInputError, readFacilityInput } from './facility-fields'

function form(minimum: string, maximum: string) {
  const data = new FormData()
  for (const [key, value] of Object.entries({
    name: 'Amihan Teepee Room', category: 'rooms', status: 'active',
    'minimum capacity': minimum, capacity: maximum, description: '', inclusions: '', 'resort access': '',
    day_tour: '2500', overnight: '3500',
  })) data.set(key, value)
  return data
}

describe('Admin facility fields', () => {
  it('preserves an optional confirmed Pax range', () => {
    expect(readFacilityInput(form('4', '6'))).toMatchObject({ minimumCapacity: 4, capacity: 6 })
    expect(readFacilityInput(form('', '6'))).toMatchObject({ minimumCapacity: null, capacity: 6 })
  })

  it('rejects a minimum above the maximum', () => {
    expect(() => readFacilityInput(form('7', '6'))).toThrowError(new FacilityInputError('Minimum Pax cannot be greater than maximum Pax.'))
  })
})
