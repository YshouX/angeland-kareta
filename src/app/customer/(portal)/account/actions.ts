'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { saveCustomerProfile, type ProfileSaveState } from '@/lib/customer/account'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { profileFields } from '@/lib/customer/profile'

export async function updateCustomerProfile(_previous: ProfileSaveState, form: FormData): Promise<ProfileSaveState> {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return { error: 'Sign in to save your profile.' }

  try {
    const input = Object.fromEntries(profileFields.map(field => [field, form.get(field)]))
    const result = await saveCustomerProfile({ customerId: identity.customerId, userId: identity.userId }, input)
    if (!('saved' in result)) return result
  } catch (error) {
    console.error('Customer profile update failed', error instanceof Error ? error.name : 'Unknown error')
    return { error: 'Your profile could not be saved. Try again.' }
  }

  revalidatePath('/customer/(portal)', 'layout')
  redirect('/customer/account?saved=1')
}
