import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { adminDatabase } from './database'
import { revokeLoggedSession } from './audit-auth'

export const sessionCookie = 'reserba-admin-session'
const sessionSeconds = 8 * 60 * 60
const deriveKey = promisify(scrypt)
const digest = (token: string) => 'reserba-admin:sha256:' + createHash('sha256').update(token).digest('hex')
const validToken = (token: string | undefined): token is string => !!token && /^[0-9a-f]{64}$/.test(token)
const provider = 'reserba-credentials'
type Identity = { id: string; name: string; email: string }

// Match angeland_require_admin. Staff profiles alone do not grant this permission.
export const activeAdministrator = `u.account_status = 'active' AND EXISTS (
  SELECT 1 FROM public.tblstaff_roles sr JOIN public.tblroles r ON r.id = sr.role_id
  WHERE sr.user_id = u.id AND lower(btrim(r.role_name)) IN ('admin', 'administrator')
)`

export const getAdministrator = cache(async () => {
  const token = (await cookies()).get(sessionCookie)?.value
  if (!validToken(token) || !process.env.DATABASE_URL) return null
  const { rows } = await adminDatabase().query<Identity>(`
    SELECT u.id::text, coalesce(nullif(btrim(u.display_name), ''), 'Administrator') AS name, u.email
    FROM public.tbluser_sessions s JOIN public.tblusers u ON u.id = s.user_id
    WHERE s.session_token = $1 AND s.expires_at > now() AND ${activeAdministrator}
  `, [digest(token)])
  return rows[0] ?? null
})

export const requireAdministrator = cache(async () => {
  const token = (await cookies()).get(sessionCookie)?.value
  if (!validToken(token) || !process.env.DATABASE_URL) redirect('/sign-in')
  const administrator = await getAdministrator()
  if (!administrator) redirect('/sign-in?adminAccess=denied')
  return administrator
})

async function verifyAdminCredentials(email: string, password: string) {
  let hashes: unknown
  try { hashes = JSON.parse(process.env.ADMIN_CREDENTIAL_HASHES ?? '{}') } catch { throw new Error('Invalid Admin credential configuration.') }
  if (!hashes || typeof hashes !== 'object' || Array.isArray(hashes)) throw new Error('Invalid Admin credential configuration.')
  const { rows } = await adminDatabase().query<{ id: string; subject: string }>(`
    SELECT u.id::text, a.provider_account_id AS subject
    FROM public.tblusers u JOIN public.tblauth_accounts a ON a.user_id = u.id
    WHERE lower(u.email) = $1 AND a.provider = $2 AND ${activeAdministrator}
    LIMIT 2
  `, [email, provider])
  const account = rows.length === 1 ? rows[0] : undefined
  const configured = account && Object.hasOwn(hashes, account.subject) ? (hashes as Record<string, unknown>)[account.subject] : undefined
  const validHash = typeof configured === 'string' && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(configured)
  const [salt, expected] = validHash ? configured.split(':') : ['00'.repeat(16), '00'.repeat(64)]
  const actual = await deriveKey(password, Buffer.from(salt, 'hex'), 64) as Buffer
  if (timingSafeEqual(actual, Buffer.from(expected, 'hex')) && validHash) return account
}

async function createAdminSession(account: { id: string; subject: string }) {
  const store = await cookies()
  const previous = store.get(sessionCookie)?.value
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + sessionSeconds * 1000)
  const result = await adminDatabase().query(`
    WITH expired AS (
      DELETE FROM public.tbluser_sessions WHERE user_id = $1
        AND session_token LIKE 'reserba-admin:sha256:%' AND (expires_at <= now() OR session_token = $4)
    ), issued AS (
    INSERT INTO public.tbluser_sessions (user_id, session_token, expires_at)
    SELECT u.id, $2, $3 FROM public.tblusers u
    WHERE u.id = $1 AND ${activeAdministrator} AND EXISTS (
      SELECT 1 FROM public.tblauth_accounts a WHERE a.user_id = u.id AND a.provider = $5 AND a.provider_account_id = $6
    ) RETURNING user_id
    ) INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
      SELECT user_id, 'auth_signed_in', 'authentication', user_id::text, '{"method":"password"}'::jsonb FROM issued
  `, [account.id, digest(token), expires, validToken(previous) ? digest(previous) : null, provider, account.subject])
  if (!result.rowCount) throw new Error('Administrator credentials changed before session creation.')
  store.set(sessionCookie, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', expires })
}

// The shared password action reserves both attempt budgets before calling this server helper.
export async function signInAdministrator(email: string, password: string) {
  if (!process.env.ADMIN_CREDENTIAL_HASHES) return false
  try {
    const account = await verifyAdminCredentials(email, password)
    if (!account) return false
    await createAdminSession(account)
    return true
  } catch (error) {
    console.error('Administrator sign-in failed', error instanceof Error ? error.name : '')
    return false
  }
}

export async function revokeAdminSession(logout = false) {
  const store = await cookies()
  const token = store.get(sessionCookie)?.value
  if (validToken(token)) {
    if (logout) await revokeLoggedSession(digest(token))
    else await adminDatabase().query('DELETE FROM public.tbluser_sessions WHERE session_token = $1', [digest(token)])
  }
  store.delete(sessionCookie)
}
