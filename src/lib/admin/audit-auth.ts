import type { PoolClient } from 'pg'
import { adminDatabase } from './database'

export async function recordAuthActivity(client: Pick<PoolClient, 'query'>,
  action: 'auth_signed_in' | 'auth_password_reset' | 'auth_sign_in_failed' | 'auth_google_linked', actor: string | null, method: 'password' | 'google') {
  await client.query(`INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id, details)
    VALUES ($1::bigint, $2, 'authentication', $1::text, jsonb_build_object('method', $3::text))`, [actor, action, method])
}

export async function recordFailedSignIn(method: 'password' | 'google') {
  try {
    await recordAuthActivity(adminDatabase(), 'auth_sign_in_failed', null, method)
  } catch {
    console.error('Could not record failed sign-in activity')
  }
}

export async function revokeLoggedSession(hashedToken: string) {
  await adminDatabase().query(`WITH revoked AS (
    DELETE FROM public.tbluser_sessions WHERE session_token = $1 RETURNING user_id, expires_at
  ) INSERT INTO public.tblaudit_logs (user_id, action, entity_name, record_id)
    SELECT user_id, 'auth_signed_out', 'authentication', user_id::text FROM revoked WHERE expires_at > now()`, [hashedToken])
}
