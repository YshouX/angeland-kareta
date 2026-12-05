'use server'

import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { adminDatabase as database } from '@/lib/admin/database'
import { authCallerNetwork } from '@/lib/auth-caller'
import { recordAuthActivity, recordFailedSignIn } from '@/lib/admin/audit-auth'
import { signInStaff } from '@/lib/admin/staff-auth'
import { revokeStaffSession } from '@/lib/admin/staff-cookie'
import { revokeAdminSession } from '@/lib/admin/auth'
import { signInAdministrator } from '@/app/admin/actions'
import { transaction } from '@/lib/customer/db'
import { consumeVerifiedEmail, requestEmailCode, verifyEmailCode } from '@/lib/customer/challenge'
import {
  customerCookie, customerPrefix, customerUser, digest, getCustomerIdentity, issueCustomerSession,
  matchesPassword, normalizeEmail, passwordHash, passwordProvider, reserveAttempt, revokeCustomerSession, setCustomerSession, validPassword,
  validToken,
} from '@/lib/customer/identity'
import { CustomerOriginUnavailable, insertProfile, parseProfile, profileName } from '@/lib/customer/profile'
import { googleConfigured, setGoogleFlow, signIn as authSignIn } from '@/lib/customer/google'

const unavailable = 'Account services are temporarily unavailable. Try again later.'
const invalidCredentials = 'Sign-in failed. Check your credentials or try again later.'

function registrationServiceError(operation: string, error: unknown) {
  // PostgreSQL messages and DETAIL can include account data or credential hashes.
  const raw = error && typeof error === 'object' && 'code' in error ? error.code : undefined
  const code = typeof raw === 'string' && /^[A-Z0-9_]{3,24}$/.test(raw) ? raw : undefined
  console.error(operation, { name: error instanceof Error ? error.name : 'Unknown error', code })
  if (code === '42P01' || code === '42703' || code === '42501') {
    return 'Registration storage is not fully configured. Contact support to continue.'
  }
  return 'Account storage is temporarily unavailable. Try again later.'
}

async function startGoogle(flow: Parameters<typeof setGoogleFlow>[0]) {
  if (!googleConfigured()) return { error: 'Google sign-in is currently unavailable.' }
  try {
    const url = await authSignIn('google',{ redirect:false,redirectTo:'/customer/google' })
    if (typeof url === 'string' && new URL(url).origin === 'https://accounts.google.com') {
      await setGoogleFlow(flow)
      return { url }
    }
  } catch { /* Report Auth.js configuration failures without exposing provider details. */ }
  return { error: 'Google sign-in is temporarily unavailable.' }
}

export async function beginCustomerGoogle(mode?: string) {
  return startGoogle({ mode: mode === 'signup' ? 'signup' : 'signin' })
}

export async function beginGoogleLink(password: string) {
  if (!googleConfigured()) return { error: 'Google sign-in is currently unavailable.' }
  const error = 'Check your current password or try again later.'
  if (typeof password !== 'string' || !password || password.length > 1024) return { error }
  try {
    const identity = await getCustomerIdentity()
    const session = (await cookies()).get(customerCookie)?.value
    if (!identity?.customerId || !validToken(session) ||
        !await reserveAttempt('google-link', identity.userId, 8, 900)) return { error }
    const { rows: [account] } = await database().query<{ hash: string }>(`
      SELECT password_hash AS hash FROM public.tblauth_accounts
      WHERE user_id=$1 AND provider=$2
    `, [identity.userId,passwordProvider])
    if (!await matchesPassword(password, account?.hash)) return { error }
    return startGoogle({ mode: 'link', session: digest(session) })
  } catch {
    return { error: unavailable }
  }
}

export async function sendCustomerCode(purpose: string, email: string) {
  try { return await requestEmailCode(purpose, email) } catch (error) {
    return { error: registrationServiceError('Customer code request failed', error) }
  }
}

export async function confirmCustomerCode(purpose: string, email: string, code: string) {
  try { return await verifyEmailCode(purpose, email, code) } catch (error) {
    return { verified: false, error: registrationServiceError('Customer code confirmation failed', error) }
  }
}

export async function signInReserba(emailInput: string, password: string, remember: boolean) {
  const email = normalizeEmail(emailInput)
  if (!email || typeof password !== 'string' || !password || password.length > 1024) return { error: invalidCredentials }
  if (!process.env.DATABASE_URL) return { error: 'Sign-in is currently unavailable.' }
  try {
    const network = await authCallerNetwork()
    if (!network || !await reserveAttempt('login-network', network, 120, 900) ||
        !await reserveAttempt('login-network-email', JSON.stringify([network, email]), 12, 900)) return { error: invalidCredentials }
    if (process.env.ADMIN_CREDENTIAL_HASHES && await signInAdministrator(email, password) === null) {
      await revokeCustomerSession()
      await revokeStaffSession()
      return { destination: '/admin' }
    }
    const staffDestination = await signInStaff(email, password)
    if (staffDestination) {
      await revokeCustomerSession()
      await revokeAdminSession()
      return { destination: staffDestination }
    }
    const { rows: [account] } = await database().query<{ id: string; hash: string }>(`
      SELECT u.id::text,a.password_hash AS hash FROM public.tblusers u
      JOIN public.tblauth_accounts a ON a.user_id=u.id JOIN public.tblcustomers c ON c.user_id=u.id
      WHERE lower(u.email)=$1 AND a.provider=$2 AND ${customerUser}
        AND (SELECT count(*) FROM public.tblusers WHERE lower(email)=$1)=1
    `, [email,passwordProvider])
    if (!await matchesPassword(password, account?.hash) || !account) {
      await recordFailedSignIn('password')
      return { error: invalidCredentials }
    }
    const session = await transaction(async client => {
      const current = await client.query('SELECT 1 FROM public.tblauth_accounts WHERE user_id=$1 AND provider=$2 AND password_hash=$3 FOR UPDATE', [account.id,passwordProvider,account.hash])
      if (!current.rowCount) return null
      return issueCustomerSession(client,account.id,remember === true)
    })
    if (!session) {
      await recordFailedSignIn('password')
      return { error: invalidCredentials }
    }
    await setCustomerSession(session)
    return { destination: '/customer' }
  } catch (error) {
    console.error('Customer sign-in failed', error instanceof Error ? error.name : '')
    return { error: unavailable }
  }
}

export async function registerCustomer(input: Record<string, string>) {
  const email = normalizeEmail(input?.email)
  const profile = parseProfile(input)
  if (!email) return 'Enter a valid email address.'
  if (!profile) return 'Check your name, contact number, date of birth, and selected city or municipality.'
  if (!validPassword(input?.password) || input.password !== input.confirmPassword) return 'Enter matching passwords of at least 8 characters.'
  try {
    const result = await transaction(async client => {
      if (!await consumeVerifiedEmail(client,'registration',email)) return { error: 'Email verification is missing or expired. Request a new code.' }
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [email])
      const { rows: [user] } = await client.query<{ id: string }>(`
        INSERT INTO public.tblusers (email,display_name,email_verified)
        SELECT $1::text,$2,true WHERE NOT EXISTS (SELECT 1 FROM public.tblusers WHERE lower(email)=$1)
        ON CONFLICT (email) DO NOTHING RETURNING id::text
      `, [email,profileName(profile)])
      if (!user) return { error: 'An account already uses this email. Sign in or use Forgot Password.' }
      // The Customer profile grants Customer access. Staff role assignments are reserved for staff.
      await insertProfile(client,user.id,profile)
      const hash = await passwordHash(input.password)
      await client.query('INSERT INTO public.tblauth_accounts (user_id,provider,provider_account_id,password_hash) VALUES ($1::bigint,$2,($1::bigint)::text,$3)', [user.id,passwordProvider,hash])
      await client.query(`INSERT INTO public.tblaudit_logs (user_id,action,entity_name,record_id)
        SELECT user_id,'customer_registered','tblcustomers',id::text FROM public.tblcustomers WHERE user_id=$1`, [user.id])
      return { session: await issueCustomerSession(client,user.id) }
    })
    if (!result.session) return result.error
    try {
      await setCustomerSession(result.session)
    } catch (error) {
      registrationServiceError('Customer account created but automatic sign-in failed', error)
      return 'Your account was created. Sign in with your new email and password.'
    }
    return null
  } catch (error) {
    if (error instanceof CustomerOriginUnavailable) return 'This city or municipality is no longer available. Choose another location.'
    return registrationServiceError('Customer registration failed', error)
  }
}

export async function resetCustomerPassword(input: { email: string; password: string; confirmation: string }) {
  const email = normalizeEmail(input?.email)
  if (!email || !validPassword(input?.password) || input.password !== input.confirmation) return 'Enter matching passwords of at least 8 characters.'
  try {
    const changed = await transaction(async client => {
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [email])
      if (!await consumeVerifiedEmail(client,'reset',email)) return false
      const hash = await passwordHash(input.password)
      const { rows: [account] } = await client.query<{ id: string }>(`
        UPDATE public.tblauth_accounts a SET password_hash=$3 FROM public.tblusers u
        WHERE a.user_id=u.id AND lower(u.email)=$1 AND a.provider=$2 AND ${customerUser}
          AND EXISTS (SELECT 1 FROM public.tblcustomers c WHERE c.user_id=u.id)
          AND (SELECT count(*) FROM public.tblusers WHERE lower(email)=$1)=1
        RETURNING u.id::text
      `, [email,passwordProvider,hash])
      if (!account) return false
      await client.query("DELETE FROM public.tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1", [email])
      await client.query('DELETE FROM public.tbluser_sessions WHERE user_id=$1 AND left(session_token,length($2))=$2', [account.id,customerPrefix])
      await recordAuthActivity(client, 'auth_password_reset', account.id, 'password')
      return true
    })
    return changed ? null : 'The verified request is unavailable or expired. Request a new code.'
  } catch {
    return unavailable
  }
}

export async function completeCustomerProfile(input: Record<string,string>) {
  const profile = parseProfile(input)
  const identity = await getCustomerIdentity()
  if (!identity || identity.customerId || !profile) return 'Check your profile fields and sign in again if needed.'
  try {
    await transaction(async client => {
      const user = await client.query(`UPDATE public.tblusers u SET display_name=$2,updated_at=now()
        WHERE u.id=$1 AND ${customerUser} AND EXISTS (
          SELECT 1 FROM public.tblauth_accounts a WHERE a.user_id=u.id AND a.provider='google'
        )`, [identity.userId,profileName(profile)])
      if (!user.rowCount) throw new Error('Profile session unavailable')
      await insertProfile(client,identity.userId,profile)
      await client.query(`INSERT INTO public.tblaudit_logs (user_id,action,entity_name,record_id)
        SELECT user_id,'customer_registered','tblcustomers',id::text FROM public.tblcustomers WHERE user_id=$1`, [identity.userId])
    })
    return null
  } catch (error) {
    if (error instanceof CustomerOriginUnavailable) return 'This city or municipality is no longer available. Choose another location.'
    return unavailable
  }
}

export async function logoutCustomer() {
  await revokeCustomerSession(true)
  redirect('/sign-in')
}
