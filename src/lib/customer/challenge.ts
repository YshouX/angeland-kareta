import { createHmac, randomInt } from 'node:crypto'
import { cookies } from 'next/headers'
import { after } from 'next/server'
import { adminDatabase as database } from '@/lib/admin/database'
import { readPublicWebsiteName } from '@/lib/public-website'
import type { PoolClient } from 'pg'
import { customerCookieOptions, customerUser, digest, normalizeEmail, opaqueToken, reserveAttempt, validToken } from './identity'

export type Purpose = 'registration' | 'reset'
const challengeCookie = (purpose: Purpose, binding?: string) => 'reserba-customer-' + (binding ? 'account-password' : purpose)
const challengeHash = (browser: string, binding?: string) => digest(binding ? browser + ':' + binding : browser)
export const emailCodeCooldown = 60
const purposeValid = (purpose: unknown): purpose is Purpose => purpose === 'registration' || purpose === 'reset'
const codeDigest = (purpose: Purpose, email: string, code: string) =>
  createHmac('sha256', process.env.CUSTOMER_CODE_SECRET!).update(JSON.stringify([purpose, email, code])).digest('hex')

async function sendCustomerEmail(email: string, subject: string, text: string) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.CUSTOMER_EMAIL_FROM, to: [email], subject, text }),
    signal: AbortSignal.timeout(9000),
  })
}

async function deliveryFailure(response: Response) {
  if (response.status !== 403 || !/@resend\.dev\b/i.test(process.env.CUSTOMER_EMAIL_FROM ?? '')) return 'provider_rejected'
  const body = await response.json().catch(() => null)
  return typeof body?.message === 'string' && /only send testing emails/i.test(body.message)
    ? 'test_sender_recipient_restricted' : 'provider_rejected'
}

async function sendCode(purpose: Purpose, email: string, code: string, binding?: string) {
  const websiteName = await readPublicWebsiteName()
  const subject = purpose === 'registration' ? `Verify your ${websiteName} email`
    : binding ? `Verify your ${websiteName} password change` : `Reset your ${websiteName} password`
  return sendCustomerEmail(email, subject, `Your code is ${code}. It expires in 10 minutes. Enter it on the ${websiteName} page where you requested it.`)
}

export async function notifyPasswordChanged(email: string) {
  if (!process.env.RESEND_API_KEY || !process.env.CUSTOMER_EMAIL_FROM) return false
  try {
    const websiteName = await readPublicWebsiteName()
    const response = await sendCustomerEmail(email, `Your ${websiteName} password changed`,
      'Your account password was changed. If you did not make this change, use Forgot Password to secure your account and contact the resort.')
    return response.ok
  } catch { return false }
}

export async function requestEmailCode(purpose: unknown, value: unknown, binding?: string): Promise<{
  error?: string; message?: string; retryAfter?: number; canVerify?: boolean
}> {
  const email = normalizeEmail(value)
  if (!purposeValid(purpose) || !email) return { error: 'Enter a valid email address.' }
  if (!process.env.DATABASE_URL) return { error: 'Account storage is temporarily unavailable. Try again later.' }
  if (!process.env.CUSTOMER_CODE_SECRET || process.env.CUSTOMER_CODE_SECRET.length < 32 ||
      !process.env.RESEND_API_KEY || !process.env.CUSTOMER_EMAIL_FROM) {
    return { error: 'Email verification is not configured. Contact support to continue.' }
  }
  const cooldownScope = 'code-cooldown:' + purpose
  const publicReset = purpose === 'reset' && !binding
  if (!await reserveAttempt(cooldownScope, email, 1, emailCodeCooldown)) {
    if (purpose !== 'reset') return { error: 'Wait a minute before requesting another code.' }
    const browser = publicReset ? (await cookies()).get(challengeCookie(purpose))?.value : undefined
    const { rows: [limit] } = await database().query<{ seconds: number; can_verify: boolean }>(`
      SELECT greatest(0, ceil(extract(epoch FROM expires_at - now())))::int AS seconds,
        EXISTS (
          SELECT 1 FROM public.tblcustomer_auth_challenges
          WHERE purpose='reset' AND email=$3 AND browser_hash=$4
            AND expires_at > now() AND verified_at IS NULL
        ) AS can_verify
      FROM public.tblcustomer_auth_limits WHERE scope=$1 AND subject_hash=$2
    `, [cooldownScope, digest(email), email, validToken(browser) ? challengeHash(browser) : null])
    return { error: 'Wait before requesting another code.', retryAfter: limit?.seconds ?? 0, canVerify: limit?.can_verify ?? false }
  }
  if (!await reserveAttempt('code-recipient:' + purpose, email, 5, 3600) ||
      !await reserveAttempt('code-global', 'all', 150, 3600)) return {
    error: 'Too many code requests. Try again later.', ...(publicReset ? { retryAfter: emailCodeCooldown } : {}),
  }

  const store = await cookies()
  const browser = opaqueToken()
  const browserHash = challengeHash(browser, binding)
  const code = String(randomInt(100_000_000)).padStart(8, '0')
  const codeHash = codeDigest(purpose,email,code)
  const placeholderHash = opaqueToken()
  // A public request has the same verification states for every recipient.
  // Only an eligible account receives a code that can match the stored hash.
  const result = await database().query<{ eligible: boolean }>(`
    WITH recipient AS (
      SELECT $1::text='registration' OR EXISTS (
        SELECT 1 FROM public.tblusers u JOIN public.tblauth_accounts a ON a.user_id=u.id
        JOIN public.tblcustomers c ON c.user_id=u.id
        WHERE lower(u.email)=$2::text AND a.provider='customer-password' AND a.password_hash IS NOT NULL
          AND ${customerUser}
      ) AS eligible
    )
    INSERT INTO public.tblcustomer_auth_challenges (purpose,email,browser_hash,code_hash,expires_at)
    SELECT $1,$2,$3,CASE WHEN eligible THEN $4 ELSE $5 END,now()+interval '10 minutes'
    FROM recipient WHERE eligible OR $6::boolean
    ON CONFLICT (purpose,email) DO UPDATE SET browser_hash=excluded.browser_hash,code_hash=excluded.code_hash,
      expires_at=excluded.expires_at,attempts=0,verified_at=NULL
    RETURNING (SELECT eligible FROM recipient) AS eligible
  `, [purpose,email,browserHash,codeHash,placeholderHash,publicReset])

  // Registration and authenticated changes can report provider rejection.
  // Password recovery keeps the same response for eligible and unknown recipients.
  if (!publicReset) {
    if (!result.rowCount) return { error: 'Email verification is unavailable for this account.' }
    let deliveryStatus: number | undefined
    let failure: string | undefined
    try {
      const response = await sendCode(purpose,email,code,binding)
      deliveryStatus = response.status
      if (!response.ok) failure = await deliveryFailure(response)
    } catch {
      failure = 'transport_error'
    }
    if (failure) {
      console.error('Customer code delivery failed', { status: deliveryStatus, reason: failure })
      await database().query(
        'DELETE FROM public.tblcustomer_auth_challenges WHERE purpose=$1 AND email=$2 AND browser_hash=$3',
        [purpose,email,browserHash],
      )
      if (failure === 'test_sender_recipient_restricted') {
        return { error: 'The test email sender can only send to the address registered with Resend. Use that address or contact support.' }
      }
      return { error: 'We could not send a verification code. Check your email address and try again in a minute.' }
    }
    store.set(challengeCookie(purpose, binding), browser, { ...customerCookieOptions, maxAge: 20 * 60 })
    return { message: 'Check your inbox for the verification code. It expires in 10 minutes.', ...(binding ? { retryAfter: emailCodeCooldown } : {}) }
  }
  store.set(challengeCookie(purpose), browser, { ...customerCookieOptions, maxAge: 20 * 60 })
  if (result.rows[0]?.eligible) after(async () => {
    try {
      const response = await sendCode(purpose,email,code)
      if (!response.ok) {
        console.error('Password reset code rejected by email provider', { status: response.status, reason: await deliveryFailure(response) })
        await database().query(`
          UPDATE public.tblcustomer_auth_challenges SET code_hash=$5
          WHERE purpose=$1 AND email=$2 AND browser_hash=$3 AND code_hash=$4
        `, [purpose,email,browserHash,codeHash,placeholderHash])
      }
    } catch {
      console.error('Password reset code delivery task failed')
    }
  })
  return { message: 'If this address is eligible, check your inbox or spam folder for a code. Codes expire after 10 minutes.', retryAfter: emailCodeCooldown }
}

export async function verifyEmailCode(purpose: unknown, value: unknown, code: unknown, binding?: string): Promise<{ verified: boolean; error?: string }> {
  const invalid = { verified: false, error: 'Code invalid. Check it and try again, or request a new code.' }
  const email = normalizeEmail(value)
  if (!purposeValid(purpose) || !email || typeof code !== 'string' || !/^\d{8}$/.test(code) || !process.env.CUSTOMER_CODE_SECRET) return invalid
  const browser = (await cookies()).get(challengeCookie(purpose, binding))?.value
  if (!validToken(browser)) return { verified: false, error: 'Request a new code in this browser.' }
  const browserHash = challengeHash(browser, binding)
  const { rows: [result] } = await database().query<{ verified: boolean }>(`
    UPDATE public.tblcustomer_auth_challenges
    SET attempts=attempts+1,
        verified_at=CASE WHEN code_hash=$4 THEN now() END,
        code_hash=CASE WHEN code_hash=$4 THEN NULL ELSE code_hash END
    WHERE purpose=$1 AND email=$2 AND browser_hash=$3 AND expires_at > now() AND attempts < 5
      AND verified_at IS NULL AND code_hash IS NOT NULL
    RETURNING verified_at IS NOT NULL AS verified
  `, [purpose,email,browserHash,codeDigest(purpose,email,code)])
  if (result?.verified) return { verified: true }
  const { rows: [challenge] } = await database().query<{ expired: boolean; attempts: number; used: boolean }>(`
    SELECT expires_at <= now() AS expired, attempts, verified_at IS NOT NULL AS used
    FROM public.tblcustomer_auth_challenges WHERE purpose=$1 AND email=$2 AND browser_hash=$3
  `, [purpose,email,browserHash])
  if (challenge?.expired) return { verified: false, error: 'This code has expired. Request a new code.' }
  if (challenge?.used) return { verified: false, error: 'This code has already been used. Request a new code if needed.' }
  if (challenge && challenge.attempts >= 5) return { verified: false, error: 'Too many incorrect codes. Request a new code.' }
  return invalid
}

export async function consumeVerifiedEmail(client: PoolClient, purpose: Purpose, email: string, binding?: string) {
  const browser = (await cookies()).get(challengeCookie(purpose, binding))?.value
  if (!validToken(browser)) return false
  const result = await client.query(`
    DELETE FROM public.tblcustomer_auth_challenges WHERE purpose=$1 AND email=$2 AND browser_hash=$3
      AND verified_at IS NOT NULL AND expires_at > now()
  `, [purpose,email,challengeHash(browser, binding)])
  return result.rowCount === 1
}
