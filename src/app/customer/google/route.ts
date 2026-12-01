import { getToken } from 'next-auth/jwt'
import { NextRequest, NextResponse } from 'next/server'
import { googleConfigured, googleCookie, googleFlowCookie, readGoogleFlow, setGoogleProfile } from '@/lib/customer/google'
import { transaction } from '@/lib/customer/db'
import { customerCookie, customerCookieOptions, customerUser, digest, issueCustomerSession, oauthPrefix, customerPrefix, reserveAttempt, validToken } from '@/lib/customer/identity'
import { revokeAdminSession } from '@/lib/admin/auth'
import { recordFailedSignIn } from '@/lib/admin/audit-auth'
import { revokeStaffSession } from '@/lib/admin/staff-cookie'

export async function GET(request: NextRequest) {
  const response = (path: string) => {
    const result = NextResponse.redirect(new URL(path, process.env.AUTH_URL || request.url))
    result.cookies.set(googleCookie,'',{ ...customerCookieOptions,maxAge:0 })
    result.cookies.set(googleFlowCookie,'',{ ...customerCookieOptions,maxAge:0 })
    return result
  }
  if (!googleConfigured()) return response('/sign-in?error=GoogleUnavailable')
  const flow = await readGoogleFlow()
  const providerError = request.nextUrl.searchParams.has('error')
  const failurePage = flow?.mode === 'link' ? '/customer/account?google=failed' :
    flow?.mode === 'signup' ? '/sign-up?error=GoogleAccount' : '/sign-in?error=GoogleAccount'
  if (providerError) return response(failurePage)
  if (!flow) return response('/sign-in')
  try {
    const claims = await getToken({ req: request, secret: process.env.AUTH_SECRET!, salt: googleCookie, cookieName: googleCookie })
    const previous = request.cookies.get(customerCookie)?.value
    if (!validToken(claims?.ticket) ||
        (flow.mode === 'link' && (!validToken(previous) || digest(previous) !== flow.session || claims.linkSession !== flow.session)) ||
        (flow.mode !== 'link' && claims.linkSession)) return response(failurePage)
    const session = await transaction(async client => {
      const key = oauthPrefix + digest(claims.ticket as string)
      // Lock the account before consuming its ticket, in the same order as an Administrator disables it.
      const { rows: [grant] } = await client.query<{ id: string }>(`
        SELECT u.id::text FROM public.tbluser_sessions s JOIN public.tblusers u ON u.id=s.user_id
        WHERE s.session_token=$1 AND s.expires_at > now() AND ${customerUser} FOR SHARE OF u
      `, [key])
      if (!grant) return null
      if (flow.mode === 'link') {
        const active = await client.query(
          'SELECT 1 FROM public.tbluser_sessions WHERE session_token=$1 AND user_id=$2 AND expires_at > now() FOR SHARE',
          [customerPrefix + flow.session, grant.id],
        )
        if (!active.rowCount) return null
      }
      const consumed = await client.query('DELETE FROM public.tbluser_sessions WHERE session_token=$1 AND expires_at > now()', [key])
      if (!consumed.rowCount) return null
      if (flow.mode === 'link') return { linked: true } as const
      if (validToken(previous)) await client.query('DELETE FROM public.tbluser_sessions WHERE session_token=$1', [customerPrefix + digest(previous)])
      return issueCustomerSession(client,grant.id,false,'google')
    })
    if (!session) {
      if (await reserveAttempt('google-login-audit', 'all', 100, 900)) await recordFailedSignIn('google')
      return response(failurePage)
    }
    if ('linked' in session) return response('/customer/account?google=linked')
    await revokeAdminSession()
    await revokeStaffSession()
    await setGoogleProfile(session.token, { firstName: claims.firstName, lastName: claims.lastName })
    const result = response('/customer')
    result.cookies.set(customerCookie,session.token,customerCookieOptions)
    return result
  } catch {
    return response(failurePage)
  }
}
