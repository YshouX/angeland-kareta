import { execFile } from 'node:child_process'
import { createHmac, randomBytes, randomUUID, scrypt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { parse } from 'dotenv'
import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { GET as availability } from '@/app/api/customer/facilities/availability/route'
import { POST as uploadProof } from '@/app/api/customer/payments/proof/route'
import { GET as readProof } from '@/app/api/customer/payments/[paymentId]/proof/route'
import { POST as submitReservation } from '@/app/api/customer/reservations/route'
import { POST as payMongoWebhook } from '@/app/api/paymongo/webhook/route'
import { confirmCustomerCode, resetCustomerPassword, sendCustomerCode, signInReserba } from '@/app/customer/actions'
import { changeCustomerStatus } from '@/app/admin/customers/actions'
import { recordAdditionalCash, resolvePaymentProof } from '@/app/admin/payment-reviews/actions'
import { reviewReservationRequest } from '@/app/admin/reservation-requests/actions'
import { recordWalkInArrival, resolveBooking } from '@/app/admin/reservations/actions'
import { POST as submitWalkIn } from '@/app/admin/reservations/walk-in/submit/route'
import { editPendingRequest, submitReservationRequest, withdrawPendingRequest } from '@/app/customer/(portal)/reservations/actions'
import { adminDatabase } from '@/lib/admin/database'
import { defaultAdminPaymentFilters } from '@/lib/admin/payment-filters'
import { dateOffset, manilaDate } from '@/lib/admin/report-filters'
import { quoteWalkIn } from '@/lib/admin/walk-in-booking'
import { uploadImagePipeline } from '@/lib/image-upload'
import { buildBookingQuote } from './booking'
import { manageCheckout, startCheckout } from './checkout-payments'
import { customerDb } from './db'
import { customerCookie, customerPrefix, digest, matchesPassword, passwordHash, reserveAttempt } from './identity'
import { proofByteLimit } from './payment-options'
import type { CheckoutConfig } from './paymongo'
import { reviewPaymentProof } from './payment-mutations'
import { loadPayment } from './payments'
import { loadReservation } from './reservations'
import { checkOwnershipInBrowser } from '../../../tests/fixtures/ownership-browser'

const browser = vi.hoisted(() => ({
  cookies: new Map<string, { value: string }>(),
  after: [] as (() => Promise<void>)[],
  checkout: null as CheckoutConfig | null,
  network: '192.0.2.1',
}))
vi.mock('node:crypto', async importOriginal => {
  const crypto = await importOriginal<typeof import('node:crypto')>()
  return { ...crypto, scrypt: vi.fn(crypto.scrypt) }
})
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-vercel-forwarded-for': browser.network }),
  cookies: async () => ({
  get: (name: string) => browser.cookies.get(name),
  set: (name: string, value: string) => browser.cookies.set(name, { value }),
  delete: (name: string) => browser.cookies.delete(name),
  }),
}))
vi.mock('./identity', async importOriginal => {
  const identity = await importOriginal<typeof import('./identity')>()
  return { ...identity, matchesPassword: vi.fn(identity.matchesPassword) }
})
vi.mock('next/server', async importOriginal => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: (work: () => Promise<void>) => { browser.after.push(work) },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', async importOriginal => ({
  ...await importOriginal<typeof import('next/navigation')>(),
  redirect: (destination: string) => { throw new Error(destination) },
}))
// The password actions import this provider configuration even for local sign-in.
vi.mock('./google', () => ({ googleConfigured: () => false, setGoogleFlow: vi.fn(), signIn: vi.fn() }))
vi.mock('./paymongo', async importOriginal => {
  const provider = await importOriginal<typeof import('./paymongo')>()
  return { ...provider, checkoutConfig: () => browser.checkout ?? provider.checkoutConfig() }
})

describe.skipIf(process.env.TARA_SERVER_AUDIT !== '1')('server controls on disposable PostgreSQL', () => {
  const origin = 'http://localhost:3000'
  const password = 'Synthetic audit password'
  const ownerEmail = 'audit-customer@example.test'
  const staffEmail = 'audit-staff@example.test'
  const dbName = 'tara_server_audit_' + randomBytes(6).toString('hex')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgddDCihiGlgQAmS0dwSl6fSkAAAAASUVORK5CYII=', 'base64')
  const outbound = vi.fn<typeof fetch>()
  let root: Client | undefined
  let db: Client | undefined
  let created = false
  let restrictedRole: string | undefined
  let owner: string
  let other: string
  let admin: string
  let dashboardStaff: string
  let fixtureFacility: string
  let code = ''
  const query = (sql: string, values: unknown[] = []) => db!.query(sql, values)
  const one = async (sql: string, values: unknown[] = []) => (await query(sql, values)).rows[0]
  const snapshot = () => one(`SELECT
    (SELECT count(*)::int FROM tblreservations) AS bookings,
    (SELECT count(*)::int FROM tblreservation_items) AS items,
    (SELECT count(*)::int FROM tblpayments) AS payments,
    (SELECT count(*)::int FROM tblpayment_proofs) AS proofs,
    (SELECT count(*)::int FROM tblmedia_assets) AS media`)

  beforeAll(async () => {
    const settings = parse(await readFile('.env'))
    const url = new URL(process.env.TARA_AUDIT_DATABASE_URL ?? settings.DATABASE_URL)
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('The audit requires a local PostgreSQL connection.')
    root = new Client({ connectionString: url.href })
    await root.connect()
    await root.query('CREATE DATABASE ' + dbName)
    created = true
    url.pathname = '/' + dbName
    vi.stubEnv('DATABASE_URL', url.href)
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('ADMIN_CREDENTIAL_HASHES', '')
    vi.stubEnv('CUSTOMER_CODE_SECRET', randomBytes(32).toString('hex'))
    vi.stubEnv('CUSTOMER_EMAIL_FROM', 'audit@example.test')
    vi.stubEnv('RESEND_API_KEY', 'audit-fake-key')
    vi.stubEnv('PAYMONGO_SECRET_KEY', '')
    vi.stubEnv('PAYMONGO_WEBHOOK_SECRET', '')
    vi.stubEnv('PAYMENT_WALLET_METHOD', 'gcash')
    vi.stubEnv('PAYMENT_WALLET_NAME', 'Synthetic audit')
    vi.stubEnv('PAYMENT_WALLET_ACCOUNT', '09000000000')
    outbound.mockImplementation(async (input, init) => {
      if (String(input) !== 'https://api.resend.com/emails') throw new Error('Unexpected outbound request in audit.')
      code = JSON.parse(String(init?.body)).text.match(/\b\d{8}\b/)?.[0] ?? ''
      return new Response(null, { status: 202 })
    })
    vi.stubGlobal('fetch', outbound)
    db = new Client({ connectionString: url.href })
    await db.connect()
    await query(await readFile('db/angeland_db.sql', 'utf8'))
    const account = async (email: string) => String((await one(
      "INSERT INTO tblusers(email,display_name,email_verified) VALUES ($1,'Audit',true) RETURNING id", [email],
    )).id)
    owner = await account(ownerEmail)
    other = await account('audit-other@example.test')
    admin = await account('audit-admin@example.test')
    for (const user of [owner, other]) {
      await query("INSERT INTO tblcustomers(user_id,first_name,last_name,origin_location_id) SELECT $1,'Synthetic','Audit',min(id) FROM tbllocations", [user])
    }
    await query("INSERT INTO tblauth_accounts(user_id,provider,provider_account_id,password_hash) VALUES ($1,'customer-password','audit-customer',$2)",
      [owner, await passwordHash(password)])
    const staff = await account(staffEmail)
    dashboardStaff = staff
    const { id: role } = await one("INSERT INTO tblroles(role_name,permissions) VALUES ('audit-dashboard',ARRAY['dashboard.view']) RETURNING id")
    await query('INSERT INTO tblstaff_roles(user_id,role_id) VALUES ($1,$2)', [staff, role])
    await query('INSERT INTO tblstaff_profiles(user_id) VALUES ($1)', [staff])
    await query("INSERT INTO tblauth_accounts(user_id,provider,provider_account_id,password_hash) VALUES ($1,'staff-password','audit-staff',$2)",
      [staff, await passwordHash(password)])
    await query("INSERT INTO tblstaff_roles(user_id,role_id) SELECT $1,id FROM tblroles WHERE role_name='administrator'", [admin])
    await query("INSERT INTO tblauth_accounts(user_id,provider,provider_account_id) VALUES ($1,'reserba-credentials','audit-admin')", [admin])
    fixtureFacility = String((await one("SELECT id FROM tblfacilities WHERE name='Amihan Teepee Room'")).id)
    if (process.env.TARA_AUDIT_RESTRICTED_ROLE === '1') {
      const role = dbName.replace('server_audit', 'audit_role')
      const password = randomBytes(32).toString('hex')
      await root.query(`CREATE ROLE ${role} LOGIN NOINHERIT PASSWORD '${password}'`)
      restrictedRole = role
      await query((await readFile('prisma/sql/application-role.sql', 'utf8')).replaceAll('angeland_app', role))
      // Maintenance still uses the separate connection that owns the schema.
      await query(await readFile('prisma/sql/customer-notification-reads.sql', 'utf8'))
      await query('CREATE TABLE public.audit_unrelated (secret text)')
      await query('CREATE FUNCTION public.audit_unrelated() RETURNS int LANGUAGE sql AS $$SELECT 1$$')
      url.username = role
      url.password = password
      vi.stubEnv('DATABASE_URL', url.href)
    }
  }, 25_000)

  afterAll(async () => {
    if (db) {
      await customerDb().$disconnect()
      await adminDatabase().end()
      await db.end()
    }
    if (created && /^tara_server_audit_[a-f0-9]{12}$/.test(dbName)) await root?.query('DROP DATABASE ' + dbName)
    if (restrictedRole) await root?.query('DROP ROLE ' + restrictedRole)
    await root?.end()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  async function createSession(user: string, role: 'customer' | 'staff' | 'admin') {
    const token = randomBytes(32).toString('hex')
    const name = role === 'customer' ? customerCookie : `reserba-${role}-session`
    const prefix = role === 'customer' ? customerPrefix : `reserba-${role}:sha256:`
    await query("INSERT INTO tbluser_sessions(user_id,session_token,expires_at) VALUES ($1,$2,now()+interval '1 hour')", [user, prefix + digest(token)])
    return { name, value: token }
  }

  async function authenticate(user: string, role: 'customer' | 'staff' | 'admin' = 'customer') {
    const cookie = await createSession(user, role)
    browser.cookies.clear()
    browser.cookies.set(cookie.name, { value: cookie.value })
  }

  it.skipIf(process.env.TARA_AUDIT_RESTRICTED_ROLE !== '1')('denies owner operations to the application login', async () => {
    const result = await adminDatabase().query(`SELECT session_user AS role, current_user AS effective,
      NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit) AS restricted,
      NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=r.oid) AS isolated
      FROM pg_roles r WHERE rolname=current_user`)
    expect(result.rows).toEqual([{ role: restrictedRole, effective: restrictedRole, restricted: true, isolated: true }])
    const client = await adminDatabase().connect()
    try {
      for (const sql of [
        'CREATE TABLE public.audit_probe (id int)', 'CREATE TEMP TABLE audit_probe (id int)',
        'ALTER TABLE public.tblreservations ADD COLUMN audit_probe int',
        'CREATE ROLE ' + restrictedRole + '_probe',
        'UPDATE public.tblaudit_logs SET action = action',
        'SELECT * FROM public.audit_unrelated',
        'SELECT public.audit_unrelated()',
      ]) {
        await client.query('BEGIN')
        try {
          await expect(client.query(sql)).rejects.toMatchObject({ code: '42501' })
        } finally {
          await client.query('ROLLBACK')
        }
      }
      await expect(client.query('CREATE DATABASE ' + dbName + '_forbidden')).rejects.toMatchObject({ code: '42501' })
    } finally {
      client.release()
    }
  })

  it('enforces a shared SQL boundary and resumes at the expired window', async () => {
    const states = await Promise.all(Array.from({ length: 3 }, () => reserveAttempt('audit-boundary', 'synthetic', 2, 60)))
    expect(states.filter(Boolean)).toHaveLength(2)
    expect(await reserveAttempt('audit-boundary', 'another', 2, 60)).toBe(true)
    await query("UPDATE tblcustomer_auth_limits SET expires_at=now() WHERE scope='audit-boundary'")
    expect(await reserveAttempt('audit-boundary', 'synthetic', 2, 60)).toBe(true)
  })

  it('accepts the twelfth Customer sign-in, rejects the next safely, and recovers', async () => {
    const count = () => one("SELECT count(*)::int AS count FROM tbluser_sessions WHERE user_id=$1", [owner])
    const initial = await count()
    const malformed = await signInReserba('invalid email', password, false)
    expect(malformed).toMatchObject({ error: expect.any(String) })
    expect(await count()).toEqual(initial)
    expect(await one("SELECT count(*)::int AS count FROM tblcustomer_auth_limits WHERE scope='login-network-email'")).toEqual({ count: 0 })
    const hashing = vi.mocked(matchesPassword).mockImplementation(async (input, hash) => input === password && Boolean(hash))
    try {
      const subject = JSON.stringify([browser.network, ownerEmail])
      for (let i = 0; i < 11; i++) expect(await reserveAttempt('login-network-email', subject, 12, 900)).toBe(true)
      expect(await signInReserba(' AUDIT-CUSTOMER@example.test ', password, false)).toEqual({ destination: '/customer' })
      const allowed = await count()
      expect(allowed.count).toBe(initial.count + 1)
      hashing.mockClear()
      expect(await signInReserba(ownerEmail, password, false)).toEqual(malformed)
      expect(hashing).not.toHaveBeenCalled()
      expect(await count()).toEqual(allowed)
      await query("UPDATE tblcustomer_auth_limits SET attempts=120 WHERE scope='login-network' AND subject_hash=$1",
        [digest(browser.network)])
      expect(await signInReserba(staffEmail, password, false)).toEqual(malformed)
      expect(hashing).not.toHaveBeenCalled()
      expect(await sendCustomerCode('registration', 'audit-sign-in-isolation@example.test')).toMatchObject({ message: expect.any(String) })
      await browser.after.shift()!()
      browser.network = '192.0.2.2'
      expect(await signInReserba(ownerEmail, password, false)).toEqual({ destination: '/customer' })
      browser.network = '192.0.2.1'
      await query("UPDATE tblcustomer_auth_limits SET expires_at=now() WHERE (scope='login-network-email' AND subject_hash=$1) OR (scope='login-network' AND subject_hash=$2)",
        [digest(subject), digest(browser.network)])
      expect(await signInReserba(ownerEmail, password, false)).toEqual({ destination: '/customer' })
    } finally {
      browser.network = '192.0.2.1'
      hashing.mockReset()
    }
  })

  it('shares the network and email sign-in budget across app processes and restarts', async () => {
    const network = '192.0.2.22'
    const email = 'audit-admin@example.test'
    const scope = 'login-network-email'
    const subject = digest(JSON.stringify([network, email]))
    const counter = () => one(`SELECT attempts, expires_at
      FROM tblcustomer_auth_limits WHERE scope=$1 AND subject_hash=$2`, [scope, subject])
    const databaseTime = async (): Promise<number> => (await one('SELECT now() AS time')).time.getTime()
    const runWorker = async (attempts: number) => {
      const { stdout } = await promisify(execFile)(process.execPath, ['--import=tsx', 'tests/fixtures/admin-sign-in-worker.ts'], {
        env: { ...process.env, TARA_AUDIT_ATTEMPTS: String(attempts), TARA_AUDIT_NETWORK: network },
        timeout: 15_000,
      })
      return JSON.parse(stdout) as { pid: number; results: boolean[] }
    }
    const start = await databaseTime()
    const [first, second] = await Promise.all([runWorker(6), runWorker(7)])
    const end = await databaseTime()
    expect(first.pid).not.toBe(second.pid)
    expect([...first.results, ...second.results].sort()).toEqual([false, ...Array<boolean>(12).fill(true)])
    const locked = await counter()
    expect(locked).toMatchObject({ attempts: 12 })
    expect(locked.expires_at.getTime()).toBeGreaterThanOrEqual(start + 900_000)
    expect(locked.expires_at.getTime()).toBeLessThanOrEqual(end + 900_000)

    const restarted = await runWorker(1)
    expect([first.pid, second.pid]).not.toContain(restarted.pid)
    expect(restarted.results).toEqual([false])
    expect(await counter()).toEqual(locked)

    await query('UPDATE tblcustomer_auth_limits SET expires_at=now() WHERE scope=$1 AND subject_hash=$2', [scope, subject])
    expect((await runWorker(1)).results).toEqual([true])
    expect(await counter()).toMatchObject({ attempts: 1 })
  }, 30_000)

  it('throttles Administrator sign-in before hashing and preserves access from another network', async () => {
    const email = 'audit-admin@example.test'
    const network = '192.0.2.20'
    const otherNetwork = '198.51.100.20'
    const originalNetwork = browser.network
    const invalid = { error: 'Sign-in failed. Check your credentials or try again later.' }
    const hashing = vi.mocked(scrypt)
    vi.stubEnv('ADMIN_CREDENTIAL_HASHES', JSON.stringify({ 'audit-admin': await passwordHash(password) }))
    browser.cookies.clear()
    browser.network = network
    try {
      for (let attempt = 0; attempt < 12; attempt++) {
        expect(await signInReserba(email, 'incorrect', false)).toEqual(invalid)
      }
      hashing.mockClear()
      expect(await signInReserba(email, password, false)).toEqual(invalid)
      expect(hashing).not.toHaveBeenCalled()

      browser.network = otherNetwork
      expect(await signInReserba(email, password, false)).toEqual({ destination: '/admin' })
      expect(hashing).toHaveBeenCalledTimes(1)
      expect(browser.cookies.has('reserba-admin-session')).toBe(true)
      expect(await signInReserba('unknown-admin@example.test', 'incorrect', false)).toEqual(invalid)

      browser.network = network
      hashing.mockClear()
      expect(await signInReserba(email, password, false)).toEqual(invalid)
      expect(hashing).not.toHaveBeenCalled()
      await query("UPDATE tblcustomer_auth_limits SET attempts=120 WHERE scope='login-network' AND subject_hash=$1", [digest(network)])
      expect(await signInReserba('unknown-admin@example.test', 'incorrect', false)).toEqual(invalid)
      expect(hashing).not.toHaveBeenCalled()
    } finally {
      browser.network = originalNetwork
      browser.cookies.clear()
      vi.stubEnv('ADMIN_CREDENTIAL_HASHES', '')
    }
  })

  it('signs in Staff through the shared password limiter', async () => {
    browser.cookies.clear()
    const subject = JSON.stringify([browser.network, staffEmail])
    for (let i = 0; i < 11; i++) expect(await reserveAttempt('login-network-email', subject, 12, 900)).toBe(true)
    expect(await signInReserba(staffEmail, password, false)).toEqual({ destination: '/admin' })
    const sessions = () => one('SELECT count(*)::int AS count FROM tbluser_sessions JOIN tblusers ON user_id=tblusers.id WHERE email=$1', [staffEmail])
    expect(await sessions()).toEqual({ count: 1 })
    expect(await signInReserba(staffEmail, password, false)).toMatchObject({ error: expect.any(String) })
    expect(await sessions()).toEqual({ count: 1 })
  })

  it('isolates public code quotas by network and action before delivering email', async () => {
    browser.cookies.clear()
    const sent = outbound.mock.calls.length
    browser.network = '192.0.2.3'
    try {
      const neutral = await sendCustomerCode('reset', 'audit-unknown@example.test')
      expect(neutral.message).toMatch(/If this address is eligible/)
      await browser.after.shift()!()
      expect(await one("SELECT count(*)::int AS count FROM tblcustomer_auth_limits WHERE scope IN ('code-send-network-email:reset','code-recipient:reset')"))
        .toEqual({ count: 0 })
      // Set the SQL window from the audit connection, then read it through the app pool.
      await query("UPDATE tblcustomer_auth_limits SET attempts=40 WHERE scope='code-request-network:reset' AND subject_hash=$1",
        [digest(browser.network)])
      expect((await sendCustomerCode('reset', ownerEmail)).error).toMatch(/Too many code requests/)
      expect(browser.after).toHaveLength(0)
      expect(outbound.mock.calls).toHaveLength(sent)
      expect(await sendCustomerCode('registration', ownerEmail)).toEqual(neutral)
      await browser.after.shift()!()
      expect(outbound.mock.calls).toHaveLength(sent)
      expect(await sendCustomerCode('registration', 'audit-new@example.test')).toEqual(neutral)
      await browser.after.shift()!()
      browser.network = '192.0.2.4'
      expect(await sendCustomerCode('reset', ownerEmail)).toEqual(neutral)
      await browser.after.shift()!()
      expect(outbound.mock.calls).toHaveLength(sent + 2)
    } finally {
      browser.network = '192.0.2.1'
    }
  })

  it('keeps recovery codes isolated across browsers and enforces cooldown, attempts, expiry and single use', async () => {
    browser.cookies.clear()
    const reset = { email: ownerEmail, password: 'Synthetic replacement password', confirmation: 'Synthetic replacement password' }
    const expireCooldown = () => query("UPDATE tblcustomer_auth_limits SET expires_at=now() WHERE scope='code-cooldown-public:reset'")
    const attempt = () => one("SELECT attempts FROM tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1 AND browser_hash=$2",
      [ownerEmail, digest(browser.cookies.get('reserba-customer-reset')!.value)])
    const submitted = await sendCustomerCode('reset', ownerEmail)
    await browser.after.shift()!()
    expect(await resetCustomerPassword(reset)).toMatch(/unavailable or expired/)
    const incorrect = code === '00000000' ? '11111111' : '00000000'
    for (let i = 0; i < 5; i++) expect((await confirmCustomerCode('reset', ownerEmail, incorrect)).verified).toBe(false)
    expect(await attempt()).toEqual({ attempts: 5 })
    const failed = await confirmCustomerCode('reset', ownerEmail, code)
    expect(failed).toMatchObject({ verified: false })
    expect(await attempt()).toEqual({ attempts: 5 })
    expect((await sendCustomerCode('reset', ownerEmail)).error).toMatch(/Wait a minute/)
    expect(browser.after).toHaveLength(0)
    await query("UPDATE tblcustomer_auth_challenges SET attempts=0, expires_at=now() WHERE purpose='reset' AND email=$1 AND browser_hash=$2",
      [ownerEmail, digest(browser.cookies.get('reserba-customer-reset')!.value)])
    expect(await confirmCustomerCode('reset', ownerEmail, code)).toEqual(failed)
    expect(await attempt()).toEqual({ attempts: 0 })
    await expireCooldown()
    expect(await sendCustomerCode('reset', ownerEmail)).toEqual(submitted)
    await browser.after.shift()!()
    const originalCode = code
    const originalCookies = new Map(browser.cookies)

    await expireCooldown()
    browser.cookies.clear()
    const sent = outbound.mock.calls.length
    expect(await sendCustomerCode('reset', ownerEmail)).toEqual(submitted)
    await browser.after.shift()!()
    expect(outbound.mock.calls).toHaveLength(sent)
    browser.network = '192.0.2.5'
    try {
      expect(await sendCustomerCode('reset', ownerEmail)).toEqual(submitted)
      await browser.after.shift()!()
      expect(await confirmCustomerCode('reset', ownerEmail, code)).toEqual({ verified: true })
    } finally {
      browser.network = '192.0.2.1'
    }

    browser.cookies = originalCookies
    expect(await confirmCustomerCode('reset', ownerEmail, originalCode)).toEqual({ verified: true })
    expect(await confirmCustomerCode('reset', ownerEmail, originalCode)).toEqual(failed)
    expect(await resetCustomerPassword(reset)).toBeNull()
    expect(await resetCustomerPassword(reset)).toMatch(/unavailable or expired/)
    expect(await signInReserba(ownerEmail, reset.password, false)).toEqual({ destination: '/customer' })
    expect(await one("SELECT 1 FROM tblcustomer_auth_challenges WHERE purpose='reset' AND email=$1", [ownerEmail])).toBeUndefined()
  })

  it('issues a registration code and rejects an immediate resend or a wrong browser', async () => {
    browser.cookies.clear()
    const email = 'audit-registration@example.test'
    const count = outbound.mock.calls.length
    expect((await sendCustomerCode('registration', email)).message).toBeDefined()
    await browser.after.shift()!()
    expect((await sendCustomerCode('registration', email)).error).toMatch(/Wait a minute/)
    const original = new Map(browser.cookies)
    browser.cookies.clear()
    expect((await confirmCustomerCode('registration', email, code)).verified).toBe(false)
    browser.cookies = original
    expect(await confirmCustomerCode('registration', email, code)).toEqual({ verified: true })
    expect(outbound.mock.calls).toHaveLength(count + 1)
  })

  it('validates availability inputs and returns one calendar month for valid and multi-month searches', async () => {
    const arrival = dateOffset(manilaDate(), 20)
    const month = arrival.slice(0, 7) + '-01'
    const get = (overrides: Record<string, string> = {}) => availability(new Request(origin + '/api/customer/facilities/availability?' +
      new URLSearchParams({ facility: fixtureFacility, visit: 'day_tour', month, arrival, ...overrides })))
    browser.cookies.clear()
    expect((await get()).status).toBe(401)
    await authenticate(owner)
    const before = await snapshot()
    const invalidInputs: Record<string, string>[] = [
      { facility: '' }, { facility: '0' }, { facility: '1.5' }, { visit: '' }, { visit: 'weekly' },
      { month: '' }, { month: '2032-02-30' }, { arrival: '2032-02-30' },
      { departure: arrival, arrival: '' }, { departure: dateOffset(arrival, -1) },
    ]
    for (const invalid of invalidInputs) {
      expect((await get(invalid)).status).toBe(400)
    }
    const dayTour = await get()
    expect(dayTour.status).toBe(200)
    expect((await dayTour.json()).estimate).toMatchObject({ available: true })
    const overnight = await get({ visit: 'overnight', departure: dateOffset(arrival, 1) })
    expect((await overnight.json()).estimate).toMatchObject({ available: true })
    const broad = await get({ visit: 'overnight', departure: dateOffset(arrival, 90) })
    expect(broad.status).toBe(200)
    const result = await broad.json()
    expect(Object.keys(result.days).length).toBeLessThanOrEqual(31)
    expect(result.estimate).toMatchObject({ available: true })
    expect(await snapshot()).toEqual(before)
  })

  async function bookingCustomer(email: string) {
    const { id } = await one("INSERT INTO tblusers(email,display_name,email_verified) VALUES ($1,'Booking audit',true) RETURNING id", [email])
    await query("INSERT INTO tblcustomers(user_id,first_name,last_name,origin_location_id) SELECT $1,'Synthetic','Booking Audit',min(id) FROM tbllocations", [id])
    return String(id)
  }

  const post = (path: string, data: FormData) => new Request(origin + path, { method: 'POST', headers: { origin }, body: data })

  it('settles only a signed, matching PayMongo sandbox checkout for the configured owner', async () => {
    const owner = await bookingCustomer('audit-paymongo-checkout@example.test')
    await authenticate(owner)
    const guest = await one('SELECT id, origin_location_id FROM tblcustomers WHERE user_id=$1', [owner])
    const otherGuest = await one('SELECT id FROM tblcustomers WHERE user_id=$1', [other])
    const day = dateOffset(manilaDate(), 100)
    const booking = await one(`INSERT INTO tblreservations
      (reference_code,customer_id,origin_location_id,booked_start_at,booked_end_at,booking_channel,submission_key,booking_charges)
      VALUES ('RES-SANDBOX-AUDIT',$1,$2,$3,$4,'online',gen_random_uuid(),$5)
      RETURNING id, reference_code`, [guest.id, guest.origin_location_id, day + 'T06:00+08:00', day + 'T17:00+08:00',
      { entrance: [], addons: [], facilityOnly: true, depositCents: 50000, nights: 0 }])
    await query("INSERT INTO tblreservation_items(reservation_id,facility_id,rate_unit,unit_rate_at_booking) VALUES($1,$2,'day_tour',2000)",
      [booking.id, fixtureFacility])
    const config: CheckoutConfig = {
      secret: 'sk_test_fixture', webhookSecret: 'sandbox-webhook-fixture',
      origin: 'https://preview.example.test', reference: booking.reference_code, live: false,
    }
    const customerId = BigInt(guest.id), reservationId = BigInt(booking.id)
    const sessions = new Map<string, { id: string; attributes: Record<string, unknown> }>()
    const creations: { key: string; reference_number: string; line_items: unknown; payment_method_types: unknown; success_url: string }[] = []
    let loseResponse = true
    const fakePayMongo = async (input: RequestInfo | URL, request?: RequestInit) => {
      const path = new URL(String(input))
      expect(path.origin).toBe('https://api.paymongo.com')
      expect(new Headers(request?.headers).get('Authorization')).toBe('Basic ' + Buffer.from(config.secret + ':').toString('base64'))
      if (path.pathname === '/v1/checkout_sessions') {
        const attrs = JSON.parse(String(request?.body)).data.attributes
        const key = new Headers(request?.headers).get('Idempotency-Key')!
        creations.push({ ...attrs, key })
        let session = sessions.get(key)
        if (!session) {
          const id = 'cs_sandbox' + (sessions.size + 1)
          session = { id, attributes: { reference_number: attrs.reference_number, status: 'active', payments: [],
            livemode: false, checkout_url: 'https://checkout.paymongo.com/' + id } }
          sessions.set(key, session)
        }
        if (loseResponse) { loseResponse = false; throw Error('Simulated lost checkout response') }
        return Response.json({ data: session })
      }
      const [id, operation] = path.pathname.split('/').slice(3)
      const session = [...sessions.values()].find(row => row.id === id)
      if (!session) return new Response(null, { status: 404 })
      if (operation === 'expire') session.attributes.status = 'expired'
      return Response.json({ data: session })
    }
    function webhook(id: string, { valid = true, live = false } = {}) {
      const body = JSON.stringify({ data: { id: 'evt_sandbox', attributes: {
        type: 'checkout_session.payment.paid', livemode: live, data: { id, attributes: {} },
      } } })
      const timestamp = Math.floor(Date.now() / 1000)
      const digest = createHmac('sha256', valid ? config.webhookSecret : 'invalid').update(timestamp + '.' + body).digest('hex')
      return payMongoWebhook(new Request(origin + '/api/paymongo/webhook', { method: 'POST', body,
        headers: { 'Paymongo-Signature': 't=' + timestamp + ',te=' + digest + ',li=' } }))
    }
    const attempt = () => one(`SELECT id, amount::text, payment_status, provider_checkout_id
      FROM tblpayments WHERE reservation_id=$1 ORDER BY id DESC LIMIT 1`, [booking.id])
    const accounting = async () => {
      const row = await attempt()
      return (await loadPayment(customerId, BigInt(row.id)))?.money
    }
    browser.checkout = config
    try {
      await outbound.withImplementation(fakePayMongo, async () => {
        await expect(startCheckout(BigInt(otherGuest.id), reservationId)).rejects.toThrow('Reservation unavailable.')
        expect(creations).toHaveLength(0)
        await expect(startCheckout(customerId, reservationId)).rejects.toThrow('Simulated lost checkout response')
        const pending = await attempt()
        expect(pending).toMatchObject({ amount: '500.00', payment_status: 'pending', provider_checkout_id: null })

        const [first, repeat] = await Promise.all([startCheckout(customerId, reservationId), startCheckout(customerId, reservationId)])
        expect(first).toBe('https://checkout.paymongo.com/cs_sandbox1')
        expect(repeat).toBe(first)
        expect(creations).toHaveLength(2)
        expect(creations[0]).toEqual(creations[1])
        expect(creations[0]).toMatchObject({
          key: expect.any(String), reference_number: 'RESERBA-PAY-' + pending.id, payment_method_types: ['qrph'],
          line_items: [{ amount: 50000, currency: 'PHP', quantity: 1 }],
          success_url: config.origin + '/customer/payments?payment=' + pending.id,
        })
        expect(await attempt()).toMatchObject({ id: pending.id, payment_status: 'pending', provider_checkout_id: 'cs_sandbox1' })
        await expect(manageCheckout(BigInt(otherGuest.id), BigInt(pending.id), 'resume')).rejects.toThrow('unavailable')
        expect(await accounting()).toMatchObject({ paid: BigInt(0), balance: BigInt(200000) })
        expect(await manageCheckout(customerId, BigInt(pending.id), 'refresh')).toMatchObject({ status: 'pending' })
        expect(await manageCheckout(customerId, BigInt(pending.id), 'close')).toMatchObject({ status: 'voided' })
        expect(await accounting()).toMatchObject({ paid: BigInt(0), balance: BigInt(200000) })

        const destination = await startCheckout(customerId, reservationId)
        expect(destination).toBe('https://checkout.paymongo.com/cs_sandbox2')
        const open = await attempt()
        expect(open.provider_checkout_id).toBe('cs_sandbox2')
        expect((await webhook('cs_sample')).status).toBe(200)
        expect((await webhook('cs_sandbox2', { valid: false })).status).toBe(400)
        expect((await webhook('cs_sandbox2', { live: true })).status).toBe(400)

        const paid = { status: 'paid', amount: 49900, currency: 'PHP', livemode: false }
        sessions.get(creations.at(-1)!.key)!.attributes.payments = [{ id: 'pay_sandbox', attributes: paid }]
        expect((await webhook('cs_sandbox2')).status).toBe(503)
        expect(await accounting()).toMatchObject({ paid: BigInt(0), balance: BigInt(200000) })
        paid.amount = 50000
        expect((await Promise.all([webhook('cs_sandbox2'), webhook('cs_sandbox2')])).map(response => response.status)).toEqual([200, 200])
        expect((await webhook('cs_sandbox2')).status).toBe(200)
        expect(await accounting()).toMatchObject({ paid: BigInt(50000), balance: BigInt(150000) })
        expect(await one('SELECT reservation_status FROM tblreservations WHERE id=$1', [booking.id])).toEqual({ reservation_status: 'pending' })
        expect(await one("SELECT count(*)::int AS count FROM tblaudit_logs WHERE action='paymongo_checkout_verified' AND record_id=$1",
          [open.id])).toEqual({ count: 1 })
        await expect(startCheckout(customerId, reservationId)).rejects.toThrow('There is no eligible amount to pay.')
      })
    } finally {
      browser.checkout = null
    }
  }, 15_000)

  const selection = (offset: number) => ({ facility: fixtureFacility, type: 'day_tour' as const, date: dateOffset(manilaDate(), offset) })
  async function bookingForm(offset: number) {
    const input = selection(offset)
    const { quote } = await buildBookingQuote(customerDb(), input)
    const data = new FormData()
    for (const [key, value] of Object.entries({
      key: randomUUID(), selection: JSON.stringify(input), quote: quote.token, method: 'cash', policy: 'accepted', paymentOption: 'down', amount: '500',
    })) data.set(key, value)
    return data
  }

  it('distinguishes overnight arrivals from checkout and rejects blocking periods at quote and submission', async () => {
    await authenticate(owner)
    const month = dateOffset(manilaDate(), 720).slice(0, 7) + '-01'
    const arrival = dateOffset(month, -1)
    const following = dateOffset(month, 1)
    const guest = await one('SELECT id, origin_location_id FROM tblcustomers WHERE user_id=$1', [other])
    async function block(start: string, end: string) {
      const { id } = await one(`INSERT INTO tblreservations
        (reference_code,customer_id,origin_location_id,booked_start_at,booked_end_at,booking_channel,reservation_status,submission_key)
        VALUES ($1,$2,$3,$4,$5,'online','confirmed',gen_random_uuid()) RETURNING id`,
      ['RES-AUDIT-' + randomUUID(), guest.id, guest.origin_location_id, start, end])
      await query("INSERT INTO tblreservation_items(reservation_id,facility_id,rate_unit,unit_rate_at_booking) VALUES($1,$2,'overnight',3500)", [id, fixtureFacility])
    }
    async function calendar(from = '', to = '', visit = 'overnight') {
      const params = new URLSearchParams({ facility: fixtureFacility, month, visit, arrival: from, departure: to })
      const response = await availability(new Request(origin + '/api/customer/facilities/availability?' + params))
      expect(response.status).toBe(200)
      return response.json()
    }
    const overnight = (date: string, checkout: string) => ({ facility: fixtureFacility, type: 'overnight' as const, date, checkout })
    await block(month + 'T22:00+08:00', following + 'T09:00+08:00')
    const arrivals = await calendar()
    expect(arrivals.days[month]).toMatchObject({ role: 'arrival', tone: 'booked', disabled: true })
    expect(arrivals.days[following]).toMatchObject({ role: 'arrival', tone: 'available', disabled: false })
    expect((await calendar(month, month, 'day_tour')).estimate).toMatchObject({ available: true })
    const selected = await calendar(arrival, month)
    expect(selected.days[month]).toMatchObject({ role: 'checkout', tone: 'available', disabled: false })
    expect(selected.estimate).toMatchObject({ available: true, checkoutBookedForArrival: true })
    await expect(buildBookingQuote(customerDb(), overnight(arrival, month))).resolves.toHaveProperty('quote')
    expect(selected.days[following]).toMatchObject({ role: 'checkout', tone: 'booked', disabled: true })
    expect((await calendar(arrival, following)).estimate).toMatchObject({ available: false, reason: 'Fully booked for this visit period.' })
    await expect(buildBookingQuote(customerDb(), overnight(arrival, following))).rejects.toThrow(/unavailable for the selected visit/)

    const exact = dateOffset(month, 4)
    await block(exact + 'T12:00+08:00', exact + 'T21:00+08:00')
    const previous = dateOffset(exact, -1)
    expect((await calendar(previous, exact)).estimate).toMatchObject({ available: true })
    await expect(buildBookingQuote(customerDb(), overnight(previous, exact))).resolves.toHaveProperty('quote')

    const checkout = dateOffset(month, 8)
    const checkin = dateOffset(checkout, -1)
    await query(`INSERT INTO tblfacility_conditions(facility_id, starts_on, ends_on, advisory, restrict_booking)
      VALUES ($1,$2,$2,'Audit river advisory',false)`, [fixtureFacility, checkout])
    const advisory = await calendar(checkin, checkout)
    expect(advisory.days[checkout]).toMatchObject({ role: 'checkout', tone: 'uncertain', disabled: false })
    expect(advisory.estimate).toMatchObject({ available: true, advisories: ['Audit river advisory'] })
    const input = overnight(checkin, checkout)
    const { quote } = await buildBookingQuote(customerDb(), input)
    const form = new FormData()
    for (const [key, value] of Object.entries({
      key: randomUUID(), selection: JSON.stringify(input), quote: quote.token, method: 'cash',
      policy: 'accepted', paymentOption: 'down', amount: '500',
    })) form.set(key, value)
    const submit = () => submitReservation(post('/api/customer/reservations', form))
    const before = await snapshot()
    await query('UPDATE tblfacility_conditions SET restrict_booking=true WHERE facility_id=$1 AND starts_on=$2', [fixtureFacility, checkout])
    const restricted = await calendar(checkin, checkout)
    expect(restricted.days[checkout]).toMatchObject({ role: 'checkout', tone: 'uncertain', disabled: true })
    expect(restricted.estimate).toMatchObject({ available: false, reason: 'Audit river advisory' })
    await expect(buildBookingQuote(customerDb(), input)).rejects.toThrow('Audit river advisory')
    const restriction = await submit()
    expect(restriction.status).toBe(400)
    expect(await restriction.json()).toMatchObject({ error: 'Audit river advisory' })
    expect(await snapshot()).toEqual(before)

    await query('DELETE FROM tblfacility_conditions WHERE facility_id=$1 AND starts_on=$2', [fixtureFacility, checkout])
    await block(checkout + 'T11:59+08:00', checkout + 'T21:00+08:00')
    const withBlock = await snapshot()
    expect((await calendar(checkin, checkout)).estimate).toMatchObject({ available: false, reason: 'Fully booked for this visit period.' })
    const collision = await submit()
    expect(collision.status).toBe(400)
    expect(await collision.json()).toMatchObject({ error: expect.stringMatching(/unavailable for the selected visit/) })
    expect(await snapshot()).toEqual(withBlock)
  }, 15_000)

  it('rejects invalid and stale reservations atomically and handles a concurrent retry once', async () => {
    const owner = await bookingCustomer('audit-booking-validation@example.test')
    await authenticate(owner)
    const initial = await snapshot()
    const calls = outbound.mock.calls.length
    const route = '/api/customer/reservations'
    const valid = await bookingForm(30)
    for (const [field, value] of [
      ['selection', JSON.stringify({ ...selection(30), date: '2032-02-30' })],
      ['selection', JSON.stringify({ ...selection(30), facility: '999999' })],
      ['selection', JSON.stringify({ ...selection(30), date: dateOffset(manilaDate(), -1) })],
      ['policy', ''], ['amount', '499.99'], ['amount', '999999'], ['quote', 'stale quote'],
    ]) {
      const bad = await bookingForm(30)
      bad.set(field, value)
      expect((await submitReservation(post(route, bad))).status).toBe(400)
      expect(await snapshot()).toEqual(initial)
    }
    const [first, retry] = await Promise.all([submitReservation(post(route, valid)), submitReservation(post(route, valid))])
    expect([first.status, retry.status]).toEqual([201, 201])
    const reservation = await first.json()
    expect(await retry.json()).toEqual(reservation)
    expect(await one(`SELECT (i.unit_rate_at_booking * 100)::int AS rate, (p.amount * 100)::int AS amount, p.payment_status AS status
      FROM tblreservation_items i JOIN tblpayments p USING (reservation_id) WHERE i.reservation_id=$1`, [reservation.id]))
      .toEqual({ rate: (await buildBookingQuote(customerDb(), selection(30))).quote.rate, amount: 50000, status: 'pending' })
    expect(await snapshot()).toEqual({ ...initial, bookings: initial.bookings+1, items: initial.items+1, payments: initial.payments+1 })
    expect(outbound.mock.calls).toHaveLength(calls)
  }, 15_000)

  it('validates proof type and byte boundary, binds access to the owner and requires authorized review', async () => {
    await authenticate(owner)
    const calls = outbound.mock.calls.length
    const route = '/api/customer/payments/proof'
    const create = await bookingForm(31)
    const booked = await submitReservation(post('/api/customer/reservations', create))
    expect(booked.status).toBe(201)
    const { id } = await booked.json()
    await query("UPDATE tblpayments SET payment_status='voided' WHERE reservation_id=$1", [id])
    const initial = await snapshot()
    const proof = (type: string, bytes: Uint8Array<ArrayBufferLike>) => {
      const data = new FormData()
      for (const [key, value] of Object.entries({ reservation: id, reference: 'AUDIT-001234567', amount: '500', paidOn: manilaDate() })) data.set(key, value)
      data.set('proof', new File([new Uint8Array(bytes)], 'audit-image', { type }))
      return data
    }
    for (const [type, bytes] of [
      ['text/plain', png], ['image/jpeg', png], ['image/png', Buffer.concat([png, Buffer.alloc(proofByteLimit+1-png.length)])],
    ] as const) {
      expect((await uploadProof(post(route, proof(type, bytes)))).status).toBe(400)
      expect(await snapshot()).toEqual(initial)
    }
    const largeBody = Buffer.concat([png, Buffer.alloc(proofByteLimit + 32 * 1024 + 1 - png.length)])
    expect((await uploadProof(post(route, proof('image/png', largeBody)))).status).toBe(413)
    browser.cookies.clear()
    expect((await uploadProof(post(route, proof('image/png', png)))).status).toBe(401)
    expect(await snapshot()).toEqual(initial)
    await authenticate(other)
    expect((await uploadProof(post(route, proof('image/png', png)))).status).toBe(400)
    expect(await snapshot()).toEqual(initial)
    await authenticate(owner)
    const boundary = Buffer.concat([png, Buffer.alloc(proofByteLimit-png.length)])
    const response = await uploadProof(post(route, proof('image/png', boundary)))
    expect(response.status).toBe(201)
    const { id: paymentId } = await response.json()
    expect(await snapshot()).toEqual({ ...initial, payments: initial.payments+1, proofs: initial.proofs+1 })
    const state = () => one("SELECT payment_status FROM tblpayments WHERE id=$1", [paymentId])
    expect(await state()).toEqual({ payment_status: 'pending' })
    const get = () => readProof(new Request(origin + route), { params: Promise.resolve({ paymentId }) })
    const own = await get()
    expect(own.status).toBe(200)
    expect(own.headers.get('cache-control')).toBe('private, no-store')
    expect(own.headers.get('content-type')).toBe('image/jpeg')
    browser.cookies.clear()
    expect((await get()).status).toBe(404)
    await authenticate(other)
    expect((await get()).status).toBe(404)
    const viewForReview = () => readProof(new Request(origin + route + '?review=1'), { params: Promise.resolve({ paymentId }) })
    expect((await viewForReview()).status).toBe(401)
    browser.cookies.clear()
    await query("UPDATE tblcustomer_auth_limits SET expires_at=now() WHERE scope='login-network-email' AND subject_hash=$1",
      [digest(JSON.stringify([browser.network, staffEmail]))])
    expect(await signInReserba(staffEmail, password, false)).toEqual({ destination: '/admin' })
    expect((await viewForReview()).status).toBe(404)
    vi.stubEnv('ADMIN_CREDENTIAL_HASHES', JSON.stringify({ 'audit-admin': await passwordHash(password) }))
    expect(await signInReserba('audit-admin@example.test', password, false)).toEqual({ destination: '/admin' })
    expect((await viewForReview()).status).toBe(200)
    vi.stubEnv('ADMIN_CREDENTIAL_HASHES', '')
    expect(await reviewPaymentProof(BigInt(other), BigInt(paymentId), 'approve', '').then(() => false, () => true)).toBe(true)
    expect(await state()).toEqual({ payment_status: 'pending' })
    await reviewPaymentProof(BigInt(admin), BigInt(paymentId), 'approve', '')
    expect(await state()).toEqual({ payment_status: 'verified' })

    await authenticate(owner)
    const beforeRetry = await snapshot()
    const duplicate = await bookingForm(32)
    duplicate.set('method', 'wallet')
    const originalProof = proof('image/png', png)
    for (const field of ['reference', 'paidOn', 'proof']) duplicate.set(field, originalProof.get(field)!)
    const rollback = await submitReservation(post('/api/customer/reservations', duplicate))
    expect(rollback.status).toBe(400)
    expect((await rollback.json()).error).toMatch(/already been submitted/)
    expect(await snapshot()).toEqual(beforeRetry)
    expect(outbound.mock.calls).toHaveLength(calls)
  }, 15_000)

  it('limits new self-service bookings per account without changing retries or availability', async () => {
    const limited = await bookingCustomer('audit-booking-limit@example.test')
    const second = await bookingCustomer('audit-booking-limit-other@example.test')
    const submit = (data: FormData) => submitReservation(post('/api/customer/reservations', data))
    const calls = outbound.mock.calls.length
    await authenticate(limited)
    const firstForm = await bookingForm(70)
    const first = await submit(firstForm)
    expect(first.status).toBe(201)
    const { id } = await first.json()
    const beforeRace = await snapshot()
    const inFlight = await Promise.all([71, 72, 73].map(bookingForm))
    const replies = await Promise.all(inFlight.map(submit))
    expect(replies.map(reply => reply.status).sort()).toEqual([201, 201, 409])
    expect(await replies.find(reply => reply.status === 409)!.json()).toMatchObject({
      error: expect.stringMatching(/wait.*reviewed/i),
    })
    const atCap = await snapshot()
    expect(atCap).toEqual({
      ...beforeRace, bookings: beforeRace.bookings + 2, items: beforeRace.items + 2, payments: beforeRace.payments + 2,
    })
    expect(await one(`SELECT count(*)::int AS count FROM tblpayments p JOIN tblreservations r ON r.id=p.reservation_id
      JOIN tblcustomers c ON c.id=r.customer_id WHERE c.user_id=$1 AND p.payment_method='cash' AND p.payment_status='pending'`, [limited]))
      .toEqual({ count: 3 })
    const retry = await submit(firstForm)
    expect(retry.status).toBe(201)
    expect(await retry.json()).toEqual({ id })
    const duplicate = await submit(await bookingForm(70))
    expect(duplicate.status).toBe(400)
    expect(await duplicate.json()).toMatchObject({ error: expect.stringMatching(/already have a pending reservation/i) })
    expect(await snapshot()).toEqual(atCap)

    // A pending booking still leaves the visit bookable for a different account.
    await authenticate(second)
    expect((await submit(await bookingForm(70))).status).toBe(201)
    await authenticate(limited)
    expect((await submit(await bookingForm(74))).status).toBe(409)

    const reviewOldest = () => query(`UPDATE tblreservations SET reservation_status='rejected' WHERE id = (
      SELECT r.id FROM tblreservations r JOIN tblcustomers c ON c.id=r.customer_id
      WHERE c.user_id=$1 AND r.reservation_status='pending' ORDER BY r.created_at, r.id LIMIT 1)`, [limited])
    await reviewOldest()
    expect((await submit(await bookingForm(74))).status).toBe(201)
    await reviewOldest()
    await reviewOldest()
    const beforeHourlyRace = await snapshot()
    const attempts = await Promise.all([75, 76].map(bookingForm))
    const outcomes = await Promise.all(attempts.map(submit))
    expect(outcomes.map(reply => reply.status).sort()).toEqual([201, 429])
    const rejected = outcomes.findIndex(reply => reply.status === 429)
    expect(await outcomes[rejected].json()).toMatchObject({ error: expect.stringMatching(/try again later/i) })
    const atHourlyLimit = await snapshot()
    expect(atHourlyLimit).toEqual({
      ...beforeHourlyRace, bookings: beforeHourlyRace.bookings + 1,
      items: beforeHourlyRace.items + 1, payments: beforeHourlyRace.payments + 1,
    })
    const sixth = attempts[rejected]
    expect((await submit(sixth)).status).toBe(429)
    expect(await snapshot()).toEqual(atHourlyLimit)

    await query("UPDATE tblreservations SET created_at=now()-interval '61 minutes' WHERE id=$1", [id])
    expect((await submit(sixth)).status).toBe(201)
    // A pending reservation needs a status change to free a slot, even later in the day.
    await query(`UPDATE tblreservations SET created_at=now()-interval '61 minutes'
      WHERE customer_id=(SELECT id FROM tblcustomers WHERE user_id=$1)`, [limited])
    const afterWindow = await snapshot()
    expect((await submit(await bookingForm(77))).status).toBe(409)
    expect(await snapshot()).toEqual(afterWindow)
    expect(outbound.mock.calls).toHaveLength(calls)
  }, 15_000)

  describe('ownership and workspace permissions', () => {
    type Booking = { id: string; reference: string; payment: string; customer: string; revision: string }
    let first: Booking
    let second: Booking
    let cash: Booking
    let viewer: string
    let reviewer: string
    let walkIn: string
    let cancellation: string
    const form = (fields: Record<string, string>) => {
      const input = new FormData()
      for (const [key, value] of Object.entries(fields)) input.set(key, value)
      return input
    }
    const filters = { status: 'pending', q: '', page: 1 } as const
    const denied = '/admin/staff-home?denied=1'
    const proofUrl = (booking: Booking) => '/api/customer/payments/' + booking.payment + '/proof'
    const getProof = (booking: Booking, review = false) => readProof(
      new Request(origin + proofUrl(booking) + (review ? '?review=1' : '')),
      { params: Promise.resolve({ paymentId: booking.payment }) },
    )
    const status = (booking: Booking) => one('SELECT reservation_status FROM tblreservations WHERE id=$1', [booking.id])
    const accessSnapshot = () => one(`SELECT
      (SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM tblreservations r) AS bookings,
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM tblpayments p) AS payments,
      (SELECT jsonb_agg(to_jsonb(h) ORDER BY id) FROM tblreservation_status_history h) AS history,
      (SELECT jsonb_agg(to_jsonb(q) ORDER BY id) FROM tblreservation_change_requests q) AS requests,
      (SELECT jsonb_agg(to_jsonb(e) ORDER BY id) FROM tblreservation_extensions e) AS extensions,
      (SELECT count(*)::int FROM tbladmin_notifications) AS notifications`)

    beforeAll(async () => {
      async function createStaff(name: string, permissions: string[]) {
        const { id } = await one('INSERT INTO tblusers(email,display_name,email_verified) VALUES ($1,$2,true) RETURNING id',
          [name + '@example.test', name])
        const { id: role } = await one('INSERT INTO tblroles(role_name,permissions) VALUES ($1,$2) RETURNING id', [name, permissions])
        await query('INSERT INTO tblstaff_roles(user_id,role_id) VALUES ($1,$2)', [id, role])
        await query('INSERT INTO tblstaff_profiles(user_id) VALUES ($1)', [id])
        return String(id)
      }
      const views = ['dashboard.view', 'reservations.view', 'payments.view', 'customers.view']
      viewer = await createStaff('ownership-viewer', views)
      reviewer = await createStaff('ownership-reviewer', [...views,
        'reservations.create', 'reservations.decide', 'reservations.requests', 'payments.review', 'payments.cash'])

      async function book(user: string, offset: number, transfer?: { reference: string; image: Buffer }): Promise<Booking> {
        await authenticate(user)
        const input = await bookingForm(offset)
        if (transfer) {
          input.set('method', 'wallet')
          input.set('reference', transfer.reference)
          input.set('paidOn', manilaDate())
          input.set('proof', new File([new Uint8Array(transfer.image)], 'ownership-proof.png', { type: 'image/png' }))
        }
        const response = await submitReservation(post('/api/customer/reservations', input))
        expect(response.status).toBe(201)
        const { id } = await response.json()
        return one(`SELECT r.id, r.reference_code AS reference, r.customer_id AS customer,
          r.schedule_revision AS revision, p.id AS payment
          FROM tblreservations r JOIN tblpayments p ON p.reservation_id=r.id WHERE r.id=$1`, [id])
      }

      first = await book(owner, 40, { reference: 'OWNERSHIP-101', image: png })
      const cropped = await uploadImagePipeline(png).extract({ left: 0, top: 0, width: 6, height: 8 }).png().toBuffer()
      second = await book(other, 42, { reference: 'OWNERSHIP-202', image: cropped })
      cash = await book(owner, 44)
    }, 15_000)

    it('returns only the selected Customer’s reservation, payment details and proof bytes', async () => {
      for (const [user, own, foreign] of [[owner, first, second], [other, second, first]] as const) {
        await authenticate(user)
        expect((await loadReservation(BigInt(own.customer), BigInt(user), BigInt(own.id)))?.row.referenceCode).toBe(own.reference)
        expect((await loadPayment(BigInt(own.customer), BigInt(own.payment)))?.booking.referenceCode).toBe(own.reference)
        const image = await getProof(own)
        expect(image.status).toBe(200)
        const stored = await one('SELECT image FROM tblpayment_proofs WHERE payment_id=$1', [own.payment])
        expect(Buffer.from(await image.arrayBuffer()).equals(stored.image)).toBe(true)
        expect(await loadReservation(BigInt(own.customer), BigInt(user), BigInt(foreign.id))).toBeNull()
        expect(await loadPayment(BigInt(own.customer), BigInt(foreign.payment))).toBeNull()
        const rejected = await getProof(foreign)
        expect(rejected.status).toBe(404)
        expect((await rejected.arrayBuffer()).byteLength).toBe(0)
      }
      expect(await one('SELECT a.image <> b.image AS distinct_images FROM tblpayment_proofs a, tblpayment_proofs b WHERE a.payment_id=$1 AND b.payment_id=$2',
        [first.payment, second.payment])).toEqual({ distinct_images: true })
      browser.cookies.clear()
      const anonymous = await getProof(first)
      expect(anonymous.status).toBe(404)
      expect((await anonymous.arrayBuffer()).byteLength).toBe(0)
    })

    it('rejects cross-owner requests without changing the booking or creating requests or notifications', async () => {
      await authenticate(owner)
      const before = await accessSnapshot()
      const input = form({ reason: 'Synthetic schedule request', date: dateOffset(manilaDate(), 43), hours: '1' })
      for (const kind of ['change', 'extension', 'cancellation'] as const) {
        expect(await submitReservationRequest(second.id, second.revision, kind, '', input)).toBe('Reservation unavailable.')
      }
      expect(await accessSnapshot()).toEqual(before)
      browser.cookies.clear()
      expect(await submitReservationRequest(first.id, first.revision, 'cancellation', '', input)).toMatch(/Sign in/)
      expect(await accessSnapshot()).toEqual(before)
      await authenticate(owner)
      await expect(submitReservationRequest(first.id, first.revision, 'cancellation', '', input)).rejects.toThrow(/tab=requests/)
      const request = await one("SELECT id, revision FROM tblreservation_change_requests WHERE reservation_id=$1 AND request_status='pending'", [first.id])
      cancellation = 'cancellation-' + request.id
      expect(await status(first)).toEqual({ reservation_status: 'pending' })
      const submitted = await accessSnapshot()
      expect(submitted.notifications).toBe(before.notifications + 1)
      await authenticate(other)
      expect(await editPendingRequest(first.id, first.revision, 'cancellation', request, input)).toEqual({ error: 'Reservation unavailable.' })
      expect(await withdrawPendingRequest(first.id, 'cancellation', request)).toEqual({ error: 'Reservation unavailable.' })
      expect(await accessSnapshot()).toEqual(submitted)
    })

    it('restricts the walk-in cash path to Staff with creation and payment capabilities', async () => {
      const url = '/admin/reservations/walk-in/submit'
      const input = form({ key: randomUUID(), customerMode: 'existing', customer: first.customer,
        facility: fixtureFacility, visit: 'day_tour', date: dateOffset(manilaDate(), 46), pax: '4',
        method: 'cash', amount: '500' })
      input.set('quote', (await quoteWalkIn(input)).token)
      await authenticate(viewer, 'staff')
      const before = await accessSnapshot()
      expect((await submitWalkIn(post(url, input))).status).toBe(403)
      await query("UPDATE tblroles SET permissions=array_append(permissions, 'reservations.create') WHERE role_name='ownership-viewer'")
      try {
        expect((await submitWalkIn(post(url, input))).status).toBe(403)
      } finally {
        await query("UPDATE tblroles SET permissions=array_remove(permissions, 'reservations.create') WHERE role_name='ownership-viewer'")
      }
      expect(await accessSnapshot()).toEqual(before)
      await authenticate(reviewer, 'staff')
      const response = await submitWalkIn(post(url, input))
      expect(response.status).toBe(201)
      const result = await response.json()
      expect(result.status).toBe('confirmed')
      const stored = await one(`SELECT r.id, p.verified_by FROM tblreservations r JOIN tblpayments p ON p.reservation_id=r.id
        WHERE r.reference_code=$1 AND r.booking_channel='walk_in' AND p.payment_status='verified'`, [result.reference])
      expect(stored.verified_by).toBe(reviewer)
      walkIn = stored.id
    })

    it.skipIf(process.env.TARA_OWNERSHIP_BROWSER !== '1')('checks customer and staff access in isolated Chrome sessions', async () => {
      const sessions = {
        owner: await createSession(owner, 'customer'),
        other: await createSession(other, 'customer'),
        viewer: await createSession(viewer, 'staff'),
        reviewer: await createSession(reviewer, 'staff'),
        dashboardStaff: await createSession(dashboardStaff, 'staff'),
        admin: await createSession(admin, 'admin'),
      }
      await checkOwnershipInBrowser({ sessions, first, second, cash, walkIn, cancellation, databaseUrl: process.env.DATABASE_URL! })
    }, 180_000)

    it('enforces booking, request, proof and both cash permissions independently of the UI', async () => {
      const approval = form({ decision: 'confirm', reason: '' })
      const requestReview = form({ decision: 'rejected', reason: 'Synthetic review reason' })
      const proofReview = form({ decision: 'approve', reason: '', confirmed: 'yes' })
      const receiveCash = form({ decision: 'cash', reason: '', confirmed: 'yes', cashAmount: '500' })
      const extraCash = form({ confirmed: 'yes', amount: '100', key: randomUUID() })
      await authenticate(viewer, 'staff')
      const before = await accessSnapshot()
      const rejected = await getProof(first, true)
      expect(rejected.status).toBe(404)
      expect((await rejected.arrayBuffer()).byteLength).toBe(0)
      await expect(resolveBooking(cash.id, filters, '', approval)).rejects.toThrow(denied)
      await expect(recordWalkInArrival(cash.id, filters, '', form({ confirmed: 'yes' }))).rejects.toThrow(denied)
      await expect(reviewReservationRequest(cancellation, '0', '', requestReview)).rejects.toThrow(denied)
      await expect(resolvePaymentProof(first.payment, '', proofReview)).rejects.toThrow(denied)
      await expect(resolvePaymentProof(cash.payment, '', receiveCash)).rejects.toThrow(denied)
      await expect(recordAdditionalCash(cash.id, defaultAdminPaymentFilters, '', extraCash)).rejects.toThrow(denied)
      expect(await accessSnapshot()).toEqual(before)

      await authenticate(reviewer, 'staff')
      expect((await getProof(first, true)).status).toBe(200)
      expect(await resolvePaymentProof(first.payment, '', proofReview)).toBe('')
      expect(await resolvePaymentProof(cash.payment, '', receiveCash)).toBe('')
      await expect(resolveBooking(cash.id, filters, '', approval)).rejects.toThrow(/saved=confirmed/)
      await expect(recordAdditionalCash(cash.id, defaultAdminPaymentFilters, '', extraCash)).rejects.toThrow(/payment=/)
      expect(await reviewReservationRequest(cancellation, '0', '', requestReview)).toBe('')

      expect(await status(cash)).toEqual({ reservation_status: 'confirmed' })
      expect(await one("SELECT changed_by FROM tblreservation_status_history WHERE reservation_id=$1 AND new_status='confirmed'", [cash.id]))
        .toEqual({ changed_by: reviewer })
      const verified = (await query('SELECT verified_by FROM tblpayments WHERE id=$1 OR reservation_id=$2 ORDER BY id',
        [first.payment, cash.id])).rows
      expect(verified).toEqual(Array.from({ length: 3 }, () => ({ verified_by: reviewer })))
      const actions = (await query('SELECT action FROM tblaudit_logs WHERE user_id=$1', [reviewer])).rows.map(row => row.action)
      expect(actions).toEqual(expect.arrayContaining(['payment_proof_verified', 'cash_payment_verified', 'reservation_confirmed']))
      expect(await one('SELECT request_status, reviewed_by FROM tblreservation_change_requests WHERE id=$1', [cancellation.split('-')[1]]))
        .toEqual({ request_status: 'rejected', reviewed_by: reviewer })
    })

    it('reserves Customer account access changes for Administrators and attributes the audit record', async () => {
      const input = form({ confirmed: 'yes', status: 'inactive', reason: 'Synthetic audit decision' })
      const initial = { error: '', message: '' }
      const target = () => one('SELECT account_status FROM tblusers WHERE id=$1', [other])
      await authenticate(owner)
      await expect(changeCustomerStatus(second.customer, initial, input)).rejects.toThrow('/sign-in')
      await authenticate(reviewer, 'staff')
      await expect(changeCustomerStatus(second.customer, initial, input)).rejects.toThrow('/sign-in')
      expect(await target()).toEqual({ account_status: 'active' })
      await authenticate(admin, 'admin')
      expect(await changeCustomerStatus(second.customer, initial, input)).toMatchObject({ error: '' })
      expect(await target()).toEqual({ account_status: 'inactive' })
      expect(await one("SELECT user_id FROM tblaudit_logs WHERE action='customer_account_disabled' AND record_id=$1", [other]))
        .toEqual({ user_id: admin })
      expect(await one('SELECT count(*)::int AS count FROM tbluser_sessions WHERE user_id=$1', [other])).toEqual({ count: 0 })
    })
  })
})
