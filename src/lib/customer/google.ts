import NextAuth from 'next-auth'
import { decode, encode } from 'next-auth/jwt'
import Google from 'next-auth/providers/google'
import { cookies } from 'next/headers'
import { recordAuthActivity } from '@/lib/admin/audit-auth'
import { transaction } from './db'
import { customerCookie, customerCookieOptions, customerPrefix, customerUser, digest, normalizeEmail, oauthPrefix, opaqueToken, passwordProvider, validToken } from './identity'

const securePrefix = process.env.NODE_ENV === 'production' ? '__Secure-' : ''
export const googleConfigured = () => !!(process.env.AUTH_SECRET?.trim() && process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim() && process.env.DATABASE_URL)
export const googleCookie = securePrefix + 'reserba-google-handoff'
export const googleFlowCookie = securePrefix + 'reserba-google-flow'
const googleProfileCookie = securePrefix + 'reserba-google-profile'

type GoogleFlow = { mode: 'signin' | 'signup' } | { mode: 'link'; session: string }
type GoogleNames = { firstName: string; lastName: string }
const profileNamePart = (value: unknown) =>
  typeof value === 'string' && value.length <= 100 && !value.includes('\0') ? value.trim() : ''

async function readGoogleCookie(name: string) {
  const token = (await cookies()).get(name)?.value
  if (!token || !process.env.AUTH_SECRET) return null
  try { return await decode({ token, secret: process.env.AUTH_SECRET, salt: name }) }
  catch { return null }
}

async function writeGoogleCookie(name: string, claims: Record<string, string>, maxAge: number) {
  const token = await encode({ token: claims, secret: process.env.AUTH_SECRET!, salt: name, maxAge })
  const store = await cookies()
  store.set(name, token, { ...customerCookieOptions, maxAge })
}

export async function setGoogleFlow(flow: GoogleFlow) {
  await writeGoogleCookie(googleFlowCookie, flow, 600)
}

export async function readGoogleFlow(): Promise<GoogleFlow | null> {
  const flow = await readGoogleCookie(googleFlowCookie)
  if (flow?.mode === 'signin' || flow?.mode === 'signup') return { mode: flow.mode }
  if (flow?.mode === 'link' && validToken(flow.session)) return { mode: flow.mode, session: flow.session }
  return null
}

export async function setGoogleProfile(session: string, names: { firstName: unknown; lastName: unknown }) {
  const firstName = profileNamePart(names.firstName)
  const lastName = profileNamePart(names.lastName)
  if (firstName || lastName) await writeGoogleCookie(googleProfileCookie, { session: digest(session), firstName, lastName }, 8 * 3600)
}

export async function readGoogleProfile(): Promise<GoogleNames | undefined> {
  const session = (await cookies()).get(customerCookie)?.value
  if (!validToken(session)) return
  const profile = await readGoogleCookie(googleProfileCookie)
  if (profile?.session === digest(session)) {
    return { firstName: profileNamePart(profile.firstName), lastName: profileNamePart(profile.lastName) }
  }
}

export async function googleTicket(subject: string, email: string, name?: string | null, linkSession?: string) {
  return transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [email])
    const { rows: [linked] } = await client.query<{ id: string; eligible: boolean }>(`
      SELECT u.id::text, (lower(u.email)=$2 AND ${customerUser}) AS eligible
      FROM public.tblauth_accounts a JOIN public.tblusers u ON u.id=a.user_id
      WHERE a.provider='google' AND a.provider_account_id=$1
      FOR SHARE OF u
    `, [subject,email])
    if (linked && !linked.eligible) return null
    let userId = linked?.id
    if (linkSession) {
      const { rows: [owner] } = await client.query<{ id: string }>(`
        SELECT u.id::text FROM public.tblusers u
        JOIN public.tbluser_sessions s ON s.user_id=u.id
        JOIN public.tblcustomers c ON c.user_id=u.id
        WHERE s.session_token=$1 AND s.expires_at > now() AND lower(u.email)=$2 AND ${customerUser}
          AND EXISTS (SELECT 1 FROM public.tblauth_accounts a
            WHERE a.user_id=u.id AND a.provider=$3 AND a.password_hash IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM public.tblauth_accounts a
            WHERE a.user_id=u.id AND a.provider='google' AND a.provider_account_id<>$4)
        FOR UPDATE OF u
      `, [customerPrefix + linkSession,email,passwordProvider,subject])
      if (!owner || (userId && userId !== owner.id)) return null
      if (!userId) {
        const created = await client.query(`
          INSERT INTO public.tblauth_accounts (user_id,provider,provider_account_id)
          VALUES ($1,'google',$2) ON CONFLICT (provider,provider_account_id) DO NOTHING
        `, [owner.id,subject])
        if (!created.rowCount) return null
        await recordAuthActivity(client, 'auth_google_linked', owner.id, 'google')
      }
      userId = owner.id
    } else if (!userId) {
      // An existing email requires its original sign-in method. Never link by email alone.
      const { rows: [user] } = await client.query<{ id: string }>(`
        INSERT INTO public.tblusers (email,display_name,email_verified)
        SELECT $1::text,$2,true WHERE NOT EXISTS (SELECT 1 FROM public.tblusers WHERE lower(email)=$1)
        ON CONFLICT (email) DO NOTHING RETURNING id::text
      `, [email,name?.trim().slice(0,200) || null])
      if (!user) return null
      userId = user.id
      await client.query("INSERT INTO public.tblauth_accounts (user_id,provider,provider_account_id) VALUES ($1,'google',$2)", [userId,subject])
    }
    const ticket = opaqueToken()
    await client.query("INSERT INTO public.tbluser_sessions (user_id,session_token,expires_at) VALUES ($1,$2,now()+interval '5 minutes')", [userId,oauthPrefix + digest(ticket)])
    return ticket
  })
}

export const { handlers, signIn } = NextAuth(() => ({
  providers: googleConfigured() ? [Google({
    clientId: process.env.AUTH_GOOGLE_ID!.trim(), clientSecret: process.env.AUTH_GOOGLE_SECRET!.trim(), checks: ['pkce', 'state'],
  })] : [],
  secret: process.env.AUTH_SECRET,
  // AUTH_URL pins the deployment origin. Local development uses the incoming localhost origin.
  trustHost: !!process.env.AUTH_URL || process.env.NODE_ENV !== 'production',
  pages: { signIn: '/customer/google', error: '/customer/google' },
  logger: { error(error) { console.error('Google OAuth failed', error.name) } },
  session: { strategy: 'jwt', maxAge: 300 },
  cookies: { sessionToken: { name: googleCookie, options: customerCookieOptions } },
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider === 'google' && profile?.email_verified === true &&
        !!normalizeEmail(profile.email) && typeof account.providerAccountId === 'string' &&
        account.providerAccountId.length > 0 && account.providerAccountId.length <= 255
    },
    async jwt({ token, account, profile }) {
      if (!account) return token
      const email = normalizeEmail(profile?.email)
      if (account.provider !== 'google' || !email || profile?.email_verified !== true) return null
      const flow = await readGoogleFlow()
      if (!flow) return null
      let linkSession: string | undefined
      if (flow.mode === 'link') {
        const session = (await cookies()).get(customerCookie)?.value
        if (!validToken(session) || digest(session) !== flow.session) return null
        linkSession = flow.session
      }
      const ticket = await googleTicket(account.providerAccountId,email,token.name,linkSession)
      return ticket ? {
        ticket, linkSession,
        firstName: profileNamePart(profile.given_name), lastName: profileNamePart(profile.family_name),
      } : null
    },
    // The one-time handoff capability stays inside the encrypted Auth.js cookie.
    session({ session }) { return { expires: session.expires } },
  },
}))
