'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { startCheckout, manageCheckout } from '@/lib/customer/checkout-payments'
import { facilityId } from '@/lib/customer/facility-options'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { PaymentInputError } from '@/lib/customer/payment-mutations'
import { paymentsPath } from '@/lib/customer/payment-options'

export async function payWithPayMongo(reservationId: string) {
  const customer = await getCustomerIdentity()
  const id = facilityId(reservationId)
  if (!id || !customer?.customerId) return 'Sign in again to pay for this reservation.'
  let url
  try {
    url = await startCheckout(BigInt(customer.customerId), id)
  } catch (error) {
    if (error instanceof PaymentInputError) return error.message
    console.error('PayMongo checkout creation failed', error instanceof Error ? error.name : '')
    revalidatePath(paymentsPath)
    return 'PayMongo could not open checkout. Open Payment Details to resume the test checkout.'
  }
  revalidatePath(paymentsPath)
  redirect(url)
}

export async function checkPayMongoCheckout(paymentId: string, _state: string, form: FormData) {
  const customer = await getCustomerIdentity()
  const id = facilityId(paymentId)
  const operation = form.get('operation')
  if (!id || !customer?.customerId) return 'Sign in again to check this payment.'
  if (operation !== 'refresh' && operation !== 'resume' && operation !== 'close') return 'Choose a valid checkout action.'
  let result
  try {
    result = await manageCheckout(BigInt(customer.customerId), id, operation)
  } catch (error) {
    if (error instanceof PaymentInputError) return error.message
    console.error('PayMongo checkout check failed', error instanceof Error ? error.name : '')
    return 'PayMongo is temporarily unavailable. Try again in a moment.'
  }
  revalidatePath(paymentsPath)
  revalidatePath('/customer/reservations')
  revalidatePath('/customer')
  if ('url' in result && result.url) redirect(result.url)
  if ('failed' in result && result.failed) return 'The latest attempt failed. Resume the test checkout to try again.'
  if ('status' in result && result.status === 'pending') return 'Waiting for payment confirmation.'
  return ''
}
