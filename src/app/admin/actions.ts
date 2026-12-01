'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { activeAdministrator, createAdminSession, requireAdministrator, revokeAdminSession, verifyAdminCredentials } from '@/lib/admin/auth'
import { adminDatabase } from '@/lib/admin/database'
import { revokeStaffSession } from '@/lib/admin/staff-cookie'

export async function signInAdministrator(email: string, password: string) {
  if (!process.env.DATABASE_URL || !process.env.ADMIN_CREDENTIAL_HASHES) return 'Administrator sign-in has not been configured.'
  if (typeof email !== 'string' || typeof password !== 'string') return 'Enter a valid email and password.'
  try {
    const account = await verifyAdminCredentials(email.trim().toLowerCase(), password)
    if (!account) return 'Sign-in failed. Check your credentials or try again later.'
    await createAdminSession(account)
  } catch (error) {
    console.error('Administrator sign-in failed', error)
    return 'Sign-in is temporarily unavailable. Try again later.'
  }
  return null
}

export async function logoutAdministrator() {
  await revokeAdminSession(true)
  redirect('/sign-in')
}

export async function logoutStaff() {
  await revokeStaffSession(true)
  redirect('/sign-in')
}

export async function updateAdministratorName(_state: string, form: FormData) {
  const user = await requireAdministrator()
  const name = form.get('name')
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return 'Enter a name between 1 and 100 characters.'
  try {
    const updated = await adminDatabase().query(
      `UPDATE public.tblusers u SET display_name = $1, updated_at = now() WHERE u.id = $2 AND ${activeAdministrator}`,
      [name.trim(), user.id],
    )
    if (!updated.rowCount) return 'Your account could not be updated.'
  } catch (error) {
    console.error('Administrator account update failed', error)
    return 'Your name could not be saved. Try again later.'
  }
  revalidatePath('/admin', 'layout')
  return 'Name saved.'
}
