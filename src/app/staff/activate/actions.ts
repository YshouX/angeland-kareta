'use server'

import { redirect } from 'next/navigation'
import { activateStaffCredential, getStaff } from '@/lib/admin/staff-auth'
import { validStaffPassword } from '@/lib/admin/staff-password'
import { reserveAttempt } from '@/lib/customer/identity'

export async function setStaffPassword(_state: string, form: FormData) {
  const staff = await getStaff()
  if (!staff?.temporary) redirect('/sign-in')
  const password = form.get('password')
  if (!validStaffPassword(password) || password !== form.get('confirm')) return 'Enter matching passwords of at least 14 characters.'
  let destination
  try {
    if (!await reserveAttempt('staff-activation', staff.id, 12, 1200)) return 'Too many attempts. Try again later.'
    destination = await activateStaffCredential(password)
  } catch {
    return 'Your password could not be saved. Sign in again and retry.'
  }
  if (!destination) return 'Choose a password different from your temporary password, or sign in again if your session expired.'
  redirect(destination)
}
