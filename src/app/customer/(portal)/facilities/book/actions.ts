'use server'

import { BookingInputError, buildBookingQuote } from '@/lib/customer/booking'
import type { BookingSelection } from '@/lib/customer/booking-options'
import { customerDb } from '@/lib/customer/db'
import { getCustomerIdentity } from '@/lib/customer/identity'

export async function quoteBooking(input: BookingSelection) {
  if (!(await getCustomerIdentity())?.customerId) return { error: 'Sign in to review your reservation costs.' }
  try {
    const { quote } = await buildBookingQuote(customerDb(), input)
    return { quote }
  } catch (error) {
    if (error instanceof BookingInputError) return { error: error.message }
    console.error('Reservation quote failed', error instanceof Error ? error.name : '')
    return { error: 'The reservation could not be priced. Try again.' }
  }
}
