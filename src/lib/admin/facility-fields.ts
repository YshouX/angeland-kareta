import { facilityCategories, paxCount, visitTypes } from '@/lib/customer/facility-options'

export const categories = ['rooms', 'cottages', 'camping', 'events'] as const
export const facilityTypes = { rooms: 'room', cottages: 'day_tour_cottage', camping: 'tent', events: 'pavilion' } as const
export const operationalStatuses = { active: 'Active', maintenance: 'Maintenance', inactive: 'Inactive' } as const
export const editableRates: Record<string, string> = { day_tour: visitTypes.day_tour.label, overnight: visitTypes.overnight.label, add_on: 'Fixed add-on' }
export const rateKeys = ['day_tour', 'overnight', 'add_on'] as const
export type RateKey = (typeof rateKeys)[number]
export type FacilityCategoryKey = (typeof categories)[number]
export const facilityCategoryLabels = facilityCategories

export class FacilityInputError extends Error {}

export function readFacilityInput(form: FormData) {
  function text(key: string, limit: number) {
    const input = form.get(key)
    if (typeof input !== 'string' || input.length > limit || input.includes('\0')) {
      throw new FacilityInputError(`Enter a valid ${key} of at most ${limit} characters.`)
    }
    return input.trim()
  }
  const name = text('name', 200)
  const category = text('category', 30)
  const operationalStatus = text('status', 30)
  if (!name || /[\r\n]/.test(name)) throw new FacilityInputError('Enter a facility name on one line.')
  if (![...categories, 'other'].some(value => value === category)) throw new FacilityInputError('Choose a facility category.')
  if (!Object.hasOwn(operationalStatuses, operationalStatus)) throw new FacilityInputError('Choose an operational status.')
  const capacityInput = form.get('capacity')
  const capacity = paxCount(capacityInput)
  if (!capacity && (capacityInput !== '' || operationalStatus === 'active')) {
    throw new FacilityInputError('Enter the maximum Pax as a positive whole number.')
  }
  const minimumCapacityInput = form.get('minimum capacity')
  const minimumCapacity = paxCount(minimumCapacityInput)
  if (!minimumCapacity && minimumCapacityInput !== '') {
    throw new FacilityInputError('Enter the minimum Pax as a positive whole number.')
  }
  if (minimumCapacity && (!capacity || minimumCapacity > capacity)) {
    throw new FacilityInputError('Minimum Pax cannot be greater than maximum Pax.')
  }
  const description = text('description', 3000) || null
  const readLines = (key: string) => [...new Set(text(key, 3500).split(/\r?\n/).map(value => value.trim()).filter(Boolean))]
  const rates = rateKeys.flatMap(key => {
    if (!form.has(key)) return []
    const value = text(key, 13)
    if (value && !/^\d{1,10}(\.\d{1,2})?$/.test(value)) {
      throw new FacilityInputError(`Enter a valid peso amount for ${editableRates[key]}.`)
    }
    return [{ key, amount: value }]
  })
  return { name, category, description, minimumCapacity: minimumCapacity ?? null, capacity: capacity ?? null,
    operationalStatus, inclusions: readLines('inclusions'), resortAccess: readLines('resort access'), rates }
}
