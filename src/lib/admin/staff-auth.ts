import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { matchesPassword, opaqueToken, passwordHash } from '@/lib/customer/identity'
import { transaction } from '@/lib/customer/db'
import { getAdministrator } from './auth'
import { recordAuthActivity } from './audit-auth'
import { adminDatabase } from './database'
import { isStaffToken, revokeStaffSession, staffCookie, staffSessionHash } from './staff-cookie'
import { normalizeStaffPermissions, staffHome, staffLanding, type StaffPermission } from './staff-permissions'

export const staffProvider = 'staff-password'
export const staffActivation = '/staff/activate'
const activeStaff = `u.account_status = 'active' AND sp.staff_status = 'active'
  AND (NOT sp.must_change_password OR sp.temporary_password_expires_at > now())
  AND NOT EXISTS (SELECT 1 FROM public.tblstaff_roles a JOIN public.tblroles r ON a.role_id = r.id
    WHERE a.user_id = u.id AND lower(btrim(r.role_name)) IN ('admin', 'administrator'))`
const selection = `u.id::text AS id, u.email, coalesce(nullif(btrim(u.display_name), ''), 'Staff') AS name,
  sp.must_change_password AS temporary,
  ARRAY(SELECT DISTINCT p FROM public.tblstaff_roles a JOIN public.tblroles r ON a.role_id = r.id
    CROSS JOIN LATERAL unnest(r.permissions) p WHERE a.user_id = u.id
      AND (split_part(p, '.', 1) || '.view') = ANY(r.permissions)) AS permissions`
type StaffRow = { id: string; email: string; name: string; temporary: boolean; permissions: string[] }

export const getStaff = cache(async () => {
  const token = (await cookies()).get(staffCookie)?.value
  if (!isStaffToken(token) || !process.env.DATABASE_URL) return null
  const { rows: [row] } = await adminDatabase().query<StaffRow>(`
    SELECT ${selection}
    FROM public.tbluser_sessions s JOIN public.tblusers u ON u.id = s.user_id
    JOIN public.tblstaff_profiles sp ON sp.user_id = u.id
    WHERE s.session_token = $1 AND s.expires_at > now() AND ${activeStaff}
  `, [staffSessionHash(token)])
  return row ? { ...row, permissions: normalizeStaffPermissions(row.permissions) } : null
})

export const getWorkspaceActor = cache(async () => {
  const administrator = await getAdministrator()
  if (administrator) return { ...administrator, administrator: true as const }
  const staff = await getStaff()
  return staff ? { ...staff, administrator: false as const } : null
})

export type WorkspaceActor = NonNullable<Awaited<ReturnType<typeof getWorkspaceActor>>>
export const canUse = (actor: WorkspaceActor, permission: StaffPermission) =>
  actor.administrator || actor.permissions.includes(permission)

export async function requireWorkspace(permission?: StaffPermission) {
  const actor = await getWorkspaceActor()
  if (!actor) redirect('/sign-in')
  if (!actor.administrator && actor.temporary) redirect(staffActivation)
  if (permission && !canUse(actor, permission)) redirect(staffHome + '?denied=1')
  return actor
}

async function storeSession(token: string, expires: Date) {
  (await cookies()).set(staffCookie, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires })
}

export async function signInStaff(email: string, password: string) {
  const { rows } = await adminDatabase().query<StaffRow & { hash: string }>(`
    SELECT ${selection}, a.password_hash AS hash FROM public.tblusers u
    JOIN public.tblstaff_profiles sp ON sp.user_id = u.id
    JOIN public.tblauth_accounts a ON a.user_id = u.id AND a.provider = $2
    WHERE lower(u.email) = $1 AND ${activeStaff} LIMIT 2
  `, [email, staffProvider])
  const candidate = rows.length === 1 ? rows[0] : undefined
  if (!await matchesPassword(password, candidate?.hash) || !candidate) return null
  const token = opaqueToken()
  const expires = new Date(Date.now() + (candidate.temporary ? 20 * 60_000 : 8 * 3_600_000))
  const row = await transaction(async client => {
    const { rows: [current] } = await client.query<StaffRow>(`
      SELECT ${selection} FROM public.tblusers u JOIN public.tblstaff_profiles sp ON sp.user_id = u.id
      JOIN public.tblauth_accounts a ON a.user_id = u.id AND a.provider = $3
      WHERE u.id = $1 AND lower(u.email) = $4 AND a.password_hash = $2 AND ${activeStaff}
      FOR SHARE OF u, sp, a
    `, [candidate.id, candidate.hash, staffProvider, email])
    if (!current) return null
    await client.query('INSERT INTO public.tbluser_sessions (user_id,session_token,expires_at) VALUES ($1,$2,$3)',
      [current.id, staffSessionHash(token), expires])
    await recordAuthActivity(client, 'auth_signed_in', current.id, 'password')
    return current
  })
  if (!row) return null
  await revokeStaffSession()
  await storeSession(token, expires)
  return row.temporary ? staffActivation : staffLanding(normalizeStaffPermissions(row.permissions))
}

export async function activateStaffCredential(password: string) {
  const session = (await cookies()).get(staffCookie)?.value
  if (!isStaffToken(session)) return null
  const hash = await passwordHash(password)
  const token = opaqueToken()
  const expires = new Date(Date.now() + 8 * 3_600_000)
  const row = await transaction(async client => {
    const { rows: [current] } = await client.query<StaffRow>(`
      SELECT ${selection} FROM public.tblusers u JOIN public.tblstaff_profiles sp ON sp.user_id = u.id
      WHERE ${activeStaff} AND sp.must_change_password AND EXISTS (SELECT 1 FROM public.tbluser_sessions s
        WHERE s.user_id = u.id AND s.session_token = $1 AND s.expires_at > now()) FOR UPDATE OF u, sp
    `, [staffSessionHash(session)])
    if (!current) return null
    const { rows: [account] } = await client.query<{ password_hash: string }>(`
      SELECT password_hash FROM public.tblauth_accounts WHERE user_id = $1 AND provider = $2 FOR UPDATE
    `, [current.id, staffProvider])
    if (!account || await matchesPassword(password, account.password_hash)) return null
    await client.query('UPDATE public.tblauth_accounts SET password_hash = $3 WHERE user_id = $1 AND provider = $2', [current.id, staffProvider, hash])
    await client.query('UPDATE public.tblstaff_profiles SET must_change_password = false, temporary_password_expires_at = NULL WHERE user_id = $1', [current.id])
    await client.query('DELETE FROM public.tbluser_sessions WHERE user_id = $1', [current.id])
    await client.query('INSERT INTO public.tbluser_sessions (user_id,session_token,expires_at) VALUES ($1,$2,$3)',
      [current.id, staffSessionHash(token), expires])
    await recordAuthActivity(client, 'auth_password_reset', current.id, 'password')
    return current
  })
  if (!row) return null
  await storeSession(token, expires)
  return staffLanding(normalizeStaffPermissions(row.permissions))
}

