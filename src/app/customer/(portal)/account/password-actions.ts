'use server'

import { cookies } from 'next/headers'
import { adminDatabase } from '@/lib/admin/database'
import { recordAuthActivity } from '@/lib/admin/audit-auth'
import { consumeVerifiedEmail, notifyPasswordChanged, requestEmailCode, verifyEmailCode } from '@/lib/customer/challenge'
import { transaction } from '@/lib/customer/db'
import {
  customerCookie, customerPrefix, customerUser, digest, getCustomerIdentity, issueCustomerSession,
  matchesPassword, normalizeEmail, passwordHash, passwordProvider, reserveAttempt, setCustomerSession, validPassword, validToken,
} from '@/lib/customer/identity'

const unavailable = 'Password management is temporarily unavailable. Try again.'
const signIn = 'Sign in again to manage your password.'
const expired = 'Email verification is missing or expired. Request a new code.'

async function accountSession() {
  const identity = await getCustomerIdentity()
  const token = (await cookies()).get(customerCookie)?.value
  const email = normalizeEmail(identity?.email)
  if (!identity?.customerId || !email || !validToken(token)) return null
  const { rows: [credential] } = await adminDatabase().query<{ hash: string }>(`
    SELECT a.password_hash AS hash FROM public.tblauth_accounts a
    WHERE a.user_id=$1 AND a.provider=$2 AND a.password_hash IS NOT NULL
  `, [identity.userId, passwordProvider])
  return credential ? { userId: identity.userId, email, token, hash: credential.hash } : null
}

export async function sendAccountPasswordCode() {
  try {
    const account = await accountSession()
    if (!account) return { error: signIn }
    return await requestEmailCode('reset', account.email, account.token)
  } catch { return { error: unavailable } }
}

export async function verifyAccountPasswordCode(code: string) {
  try {
    const account = await accountSession()
    if (!account) return { verified: false, error: signIn }
    return await verifyEmailCode('reset', account.email, code, account.token)
  } catch { return { verified: false, error: unavailable } }
}

export async function changeCustomerPassword(input: {
  method: 'current' | 'email'; current?: string; password: string; confirmation: string
}) {
  if (input?.method !== 'current' && input?.method !== 'email') return { error: 'Choose a verification method.' }
  if (!validPassword(input.password)) return { error: 'Use 8 to 1,024 characters with at least one non-space character.' }
  if (input.password !== input.confirmation) return { error: 'The new passwords must match.' }
  try {
    const account = await accountSession()
    if (!account) return { error: signIn }
    if (input.method === 'current') {
      if (typeof input.current !== 'string' || !input.current || input.current.length > 1024) return { error: 'Enter your current password.' }
      if (!await reserveAttempt('account-password-change', account.userId, 8, 900)) {
        return { error: 'Too many attempts. Try again later or verify via email.' }
      }
      if (!await matchesPassword(input.current, account.hash)) return { error: 'Your current password is incorrect.' }
    }
    const verifiedHash = input.method === 'current' ? await passwordHash(input.password) : undefined
    const session = await transaction(async client => {
      if (input.method === 'email' && !await consumeVerifiedEmail(client, 'reset', account.email, account.token)) return null
      const hash = verifiedHash ?? await passwordHash(input.password)
      // Use the same challenge-before-credential lock order as public recovery.
      if (input.method === 'current') {
        await client.query("DELETE FROM public.tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1", [account.email])
      }
      const { rows: [current] } = await client.query<{ hash: string }>(`
        SELECT a.password_hash AS hash FROM public.tblauth_accounts a JOIN public.tblusers u ON u.id=a.user_id
        WHERE a.user_id=$1 AND a.provider=$2 AND lower(u.email)=$3 AND ${customerUser}
          AND EXISTS (SELECT 1 FROM public.tbluser_sessions s WHERE s.user_id=u.id AND s.session_token=$4 AND s.expires_at>now())
        FOR UPDATE OF a FOR SHARE OF u
      `, [account.userId, passwordProvider, account.email, customerPrefix + digest(account.token)])
      if (!current || current.hash !== account.hash) throw new Error('Account changed')
      await client.query('UPDATE public.tblauth_accounts SET password_hash=$3 WHERE user_id=$1 AND provider=$2',
        [account.userId, passwordProvider, hash])
      await client.query('DELETE FROM public.tbluser_sessions WHERE user_id=$1 AND left(session_token,length($2))=$2',
        [account.userId, customerPrefix])
      await recordAuthActivity(client, 'auth_password_reset', account.userId, 'password')
      return issueCustomerSession(client, account.userId)
    })
    if (!session) return { error: expired, verificationExpired: true }
    let reauthenticate = false
    try { await setCustomerSession(session) } catch { reauthenticate = true }
    const notified = await notifyPasswordChanged(account.email)
    return { saved: true, notified, reauthenticate }
  } catch { return { error: unavailable } }
}
