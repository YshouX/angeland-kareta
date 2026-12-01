'use server'

import { revalidatePath } from 'next/cache'
import { requireAdministrator } from '@/lib/admin/auth'
import { CustomerStatusError, setAdminCustomerStatus } from '@/lib/admin/customers'
import { facilityId } from '@/lib/customer/facility-options'

type StatusResult = { error: string; message: string }

export async function changeCustomerStatus(id: string, _state: StatusResult, form: FormData): Promise<StatusResult> {
  const actor = await requireAdministrator()
  const customer = facilityId(id)
  const status = form.get('status')
  const reason = form.get('reason')
  if (!customer || form.get('confirmed') !== 'yes' || (status !== 'active' && status !== 'inactive')) {
    return { error: 'Confirm the account change to continue.', message: '' }
  }
  if (typeof reason !== 'string' || reason.trim().length > 500 || reason.includes('\0')) {
    return { error: 'Enter a reason of up to 500 characters.', message: '' }
  }
  try {
    await setAdminCustomerStatus(BigInt(actor.id), customer, status === 'active', status === 'inactive' ? reason.trim() : '')
  } catch (error) {
    if (error instanceof CustomerStatusError) return { error: error.message, message: '' }
    console.error('Customer status update failed', error instanceof Error ? error.name : '')
    return { error: 'The account could not be updated. Try again.', message: '' }
  }
  revalidatePath('/admin/customers')
  return { error: '', message: status === 'active' ? 'Customer account enabled.' : 'Customer account disabled.' }
}
