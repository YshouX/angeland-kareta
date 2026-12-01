import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { adminDatabase } from './database'
import { revokeLoggedSession } from './audit-auth'

export const staffCookie = 'reserba-staff-session'
export const staffSessionHash = (token: string) => 'reserba-staff:sha256:' + createHash('sha256').update(token).digest('hex')
export function isStaffToken(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
}

export async function revokeStaffSession(logout = false) {
  const store = await cookies()
  const token = store.get(staffCookie)?.value
  if (isStaffToken(token)) {
    if (logout) await revokeLoggedSession(staffSessionHash(token))
    else await adminDatabase().query('DELETE FROM public.tbluser_sessions WHERE session_token = $1', [staffSessionHash(token)])
  }
  store.delete(staffCookie)
}
