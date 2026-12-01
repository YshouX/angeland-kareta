import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { adminDatabase as database } from '@/lib/admin/database'
import { revokeAdminSession } from '@/lib/admin/auth'
import { recordAuthActivity, revokeLoggedSession } from '@/lib/admin/audit-auth'
import { revokeStaffSession } from '@/lib/admin/staff-cookie'
import type { PoolClient } from 'pg'

export { validPassword } from './password-validation'
export { reserveAttempt } from '@/lib/auth-rate-limit'

export const passwordProvider = 'customer-password'
export const customerCookie = 'reserba-customer-session'
export const customerPrefix = 'reserba-customer:sha256:'
export const oauthPrefix = 'reserba-customer-oauth:sha256:'
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const opaqueToken = () => randomBytes(32).toString('hex')
export const validToken = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
export const customerCookieOptions = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' } as const
export const customerOnly = `NOT EXISTS (SELECT 1 FROM public.tblstaff_roles sr WHERE sr.user_id=u.id)
  AND NOT EXISTS (SELECT 1 FROM public.tblstaff_profiles sp WHERE sp.user_id=u.id)
  AND NOT EXISTS (SELECT 1 FROM public.tblauth_accounts a WHERE a.user_id=u.id AND a.provider IN ('reserba-credentials','staff-password'))`
export const customerUser = `u.account_status = 'active' AND u.email_verified AND ${customerOnly}`

const derive = promisify(scrypt)
export function normalizeEmail(value: unknown) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return email.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''
}

export async function passwordHash(password: string) {
  const salt = randomBytes(16)
  return salt.toString('hex') + ':' + (await derive(password, salt, 64) as Buffer).toString('hex')
}

export async function matchesPassword(password: string, hash?: string | null) {
  const valid = !!hash && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)
  const [salt, expected] = valid ? hash!.split(':') : ['00'.repeat(16), '00'.repeat(64)]
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64) as Buffer
  return timingSafeEqual(actual, Buffer.from(expected, 'hex')) && valid
}

export const getCustomerIdentity = cache(async () => {
  const token = (await cookies()).get(customerCookie)?.value
  if (!validToken(token) || !process.env.DATABASE_URL) return null
  const { rows: [identity] } = await database().query<{ userId: string; customerId: string | null; email: string; firstName: string | null; name: string }>(`
    SELECT u.id::text AS "userId", c.id::text AS "customerId", u.email, c.first_name AS "firstName",
      coalesce(nullif(concat_ws(' ',c.first_name,c.middle_name,c.last_name,c.suffix),''),u.display_name,'Customer') AS name
    FROM public.tbluser_sessions s JOIN public.tblusers u ON u.id=s.user_id
    LEFT JOIN public.tblcustomers c ON c.user_id=u.id
    WHERE s.session_token=$1 AND s.expires_at > now() AND ${customerUser}
  `, [customerPrefix + digest(token)])
  return identity ?? null
})

export async function requireCustomer() {
  const identity = await getCustomerIdentity()
  if (!identity) redirect('/sign-in')
  if (!identity.customerId) redirect('/customer/profile-setup')
  return { ...identity, customerId: identity.customerId }
}

export async function issueCustomerSession(client: PoolClient, userId: string, remember = false, method: 'password' | 'google' = 'password') {
  const token = opaqueToken()
  const expires = new Date(Date.now() + (remember ? 30 * 24 : 8) * 3600000)
  const issued = await client.query(`
    INSERT INTO public.tbluser_sessions (user_id,session_token,expires_at)
    SELECT u.id,$2,$3 FROM public.tblusers u WHERE u.id=$1 AND ${customerUser}
    FOR SHARE OF u
  `, [userId, customerPrefix + digest(token), expires])
  if (!issued.rowCount) throw new Error('Customer session denied.')
  await recordAuthActivity(client, 'auth_signed_in', userId, method)
  return { token, expires, remember }
}

export async function setCustomerSession(session: Awaited<ReturnType<typeof issueCustomerSession>>) {
  const store = await cookies()
  const previous = store.get(customerCookie)?.value
  if (validToken(previous)) await database().query('DELETE FROM public.tbluser_sessions WHERE session_token=$1', [customerPrefix + digest(previous)])
  await revokeAdminSession()
  await revokeStaffSession()
  store.set(customerCookie, session.token, { ...customerCookieOptions, ...(session.remember ? { expires: session.expires } : {}) })
}

export async function revokeCustomerSession(logout = false) {
  const store = await cookies()
  const token = store.get(customerCookie)?.value
  if (validToken(token)) {
    const hashed = customerPrefix + digest(token)
    if (logout) await revokeLoggedSession(hashed)
    else await database().query('DELETE FROM public.tbluser_sessions WHERE session_token=$1', [hashed])
  }
  store.delete(customerCookie)
}
