'use server'

import { randomUUID } from 'node:crypto'
import { searchWalkInCustomers } from '@/lib/admin/customers'
import { manilaDate } from '@/lib/admin/report-filters'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { quoteWalkIn } from '@/lib/admin/walk-in-booking'
import { BookingInputError } from '@/lib/customer/booking'
import { loadFacilities } from '@/lib/customer/facilities'
import { walletSettings } from '@/lib/customer/payment-proof'
import { listLocations } from '@/lib/customer/profile'

export async function loadWalkInOptions() {
  const actor = await requireWorkspace('reservations.create')
  const [facilities, locations] = await Promise.all([loadFacilities(), listLocations()])
  return {
    facilities: facilities.filter(facility => facility.operationalStatus === 'active' && facility.capacity && facility.rates.length),
    locations, today: manilaDate(), submissionKey: randomUUID(),
    canCash: canUse(actor, 'payments.cash'), canConfirm: canUse(actor, 'reservations.decide'),
    wallet: canUse(actor, 'payments.review') ? walletSettings()?.label ?? null : null,
  }
}

export async function findWalkInCustomers(query: string) {
  await requireWorkspace('reservations.create')
  return searchWalkInCustomers(query)
}

export async function checkWalkInAvailability(form: FormData) {
  await requireWorkspace('reservations.create')
  try {
    return { quote: await quoteWalkIn(form) }
  } catch (error) {
    if (error instanceof BookingInputError) return { error: error.message }
    console.error('Walk-in availability check failed', error instanceof Error ? error.name : '')
    return { error: 'Availability could not be checked. Try again.' }
  }
}
