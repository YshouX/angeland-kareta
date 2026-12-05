import { createHash } from 'node:crypto'
import { adminDatabase } from './admin/database'

const hashSubject = (subject: string) => createHash('sha256').update(subject).digest('hex')

export async function reserveAttempt(scope: string, subject: string, limit: number, seconds: number) {
  const { rowCount } = await adminDatabase().query(`
    INSERT INTO public.tblcustomer_auth_limits (scope, subject_hash, attempts, expires_at)
    VALUES ($1,$2,1,now()+make_interval(secs => $4::int))
    ON CONFLICT (scope,subject_hash) DO UPDATE SET
      attempts=CASE WHEN tblcustomer_auth_limits.expires_at <= now() THEN 1 ELSE tblcustomer_auth_limits.attempts+1 END,
      expires_at=CASE WHEN tblcustomer_auth_limits.expires_at <= now() THEN excluded.expires_at ELSE tblcustomer_auth_limits.expires_at END
    WHERE tblcustomer_auth_limits.expires_at <= now() OR tblcustomer_auth_limits.attempts < $3
    RETURNING 1
  `, [scope, hashSubject(subject), limit, seconds])
  return rowCount === 1
}

export async function reservePasswordSignInAttempt(network: string, email: string) {
  return await reserveAttempt('login-network', network, 120, 900) &&
    await reserveAttempt('login-network-email', JSON.stringify([network, email]), 12, 900)
}
