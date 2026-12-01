import { createHash } from 'node:crypto'
import { adminDatabase } from './admin/database'

const hashSubject = (subject: string) => createHash('sha256').update(subject).digest('hex')

export async function reserveAttemptWindow(scope: string, subject: string, limit: number, seconds: number) {
  const { rows: [window] } = await adminDatabase().query<{ expires_at: string }>(`
    INSERT INTO public.tblcustomer_auth_limits (scope, subject_hash, attempts, expires_at)
    VALUES ($1,$2,1,now()+make_interval(secs => $4::int))
    ON CONFLICT (scope,subject_hash) DO UPDATE SET
      attempts=CASE WHEN tblcustomer_auth_limits.expires_at <= now() THEN 1 ELSE tblcustomer_auth_limits.attempts+1 END,
      expires_at=CASE WHEN tblcustomer_auth_limits.expires_at <= now() THEN excluded.expires_at ELSE tblcustomer_auth_limits.expires_at END
    WHERE tblcustomer_auth_limits.expires_at <= now() OR tblcustomer_auth_limits.attempts < $3
    RETURNING expires_at::text
  `, [scope, hashSubject(subject), limit, seconds])
  return window?.expires_at ?? null
}

export async function reserveAttempt(scope: string, subject: string, limit: number, seconds: number) {
  return (await reserveAttemptWindow(scope, subject, limit, seconds)) !== null
}

export async function clearAttemptWindow(scope: string, subject: string, expiresAt: string) {
  // Match the exact database timestamp so a successful attempt only clears its own window.
  await adminDatabase().query(`
    DELETE FROM public.tblcustomer_auth_limits
    WHERE scope=$1 AND subject_hash=$2 AND expires_at=$3::timestamptz
  `, [scope, hashSubject(subject), expiresAt])
}
