import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { authCallerNetwork } from '@/lib/auth-caller'
import { consumeVerifiedEmail, requestEmailCode, verifyEmailCode } from './challenge'
import type { PoolClient } from 'pg'

const mocks = vi.hoisted(() => ({ query: vi.fn(), set: vi.fn(), get: vi.fn(), headers: vi.fn(), after: vi.fn(), reserveAttempt: vi.fn() }))
vi.mock('@/lib/admin/database', () => ({ adminDatabase: () => ({ query: mocks.query }) }))
vi.mock('next/headers', () => ({ headers: mocks.headers, cookies: async () => ({ set: mocks.set, get: mocks.get }) }))
vi.mock('next/server', () => ({ after: mocks.after }))
vi.mock('./identity', async importOriginal => ({
  ...await importOriginal<typeof import('./identity')>(),
  reserveAttempt: mocks.reserveAttempt,
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.reserveAttempt.mockResolvedValue(true)
  vi.stubEnv('VERCEL', '')
  vi.stubEnv('DATABASE_URL', 'postgresql://test.invalid')
  vi.stubEnv('CUSTOMER_CODE_SECRET', 'x'.repeat(32))
  vi.stubEnv('RESEND_API_KEY', 'fixture-key')
  vi.stubEnv('CUSTOMER_EMAIL_FROM', 'test@localhost.invalid')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('removes the failed authenticated challenge and reports a sending error without setting a verification cookie', async () => {
  mocks.query.mockResolvedValue({ rows: [{ eligible: true }] })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 403 })))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const result = await requestEmailCode('reset', 'customer@example.test', 'session-one')
    expect(result.error).toMatch(/could not send/)
    expect(mocks.set).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenLastCalledWith(expect.stringContaining('DELETE FROM public.tblcustomer_auth_challenges'), [
      'reset', 'customer@example.test', expect.stringMatching(/^[a-f0-9]{64}$/), expect.stringMatching(/^[a-f0-9]{64}$/),
    ])
  } finally {
    log.mockRestore()
  }
})

it('gives the same public verification error for invalid, expired or unknown requests', async () => {
  mocks.get.mockReturnValue({ value: 'ff'.repeat(32) })
  mocks.query.mockResolvedValue({ rows: [] })
  await expect(verifyEmailCode('registration', 'customer@example.test', '12345678'))
    .resolves.toEqual({ verified: false, error: 'Code invalid. Check it and try again, or request a new code.' })
  expect(mocks.query).toHaveBeenCalledOnce()
})

it('keeps the password reset response neutral for unknown addresses', async () => {
  mocks.query.mockResolvedValue({ rowCount: 1, rows: [{ eligible: false }] })
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  await expect(requestEmailCode('reset', 'customer@example.test')).resolves.toEqual({
    message: expect.stringMatching(/If this address is eligible/), retryAfter: 60,
  })
  expect(mocks.set).toHaveBeenCalled()
  expect(mocks.query).not.toHaveBeenCalled()
  await mocks.after.mock.calls[0][0]()
  expect(send).not.toHaveBeenCalled()
  expect(mocks.reserveAttempt.mock.calls.map(([scope]) => scope)).toEqual(['code-request-network:reset', 'code-cooldown-public:reset'])
})

it('reports the cooldown without checking whether the address has an account or sending again', async () => {
  mocks.get.mockReturnValue({ value: 'ab'.repeat(32) })
  mocks.reserveAttempt.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
  await expect(requestEmailCode('reset', 'customer@example.test')).resolves.toEqual({
    error: 'Wait a minute before requesting another code.', retryAfter: 60, canVerify: true,
  })
  expect(mocks.query).not.toHaveBeenCalled()
  expect(mocks.after).not.toHaveBeenCalled()
  expect(mocks.set).not.toHaveBeenCalled()
})

it('reports a Resend test-sender rejection privately and deletes only the rejected code', async () => {
  vi.stubEnv('CUSTOMER_EMAIL_FROM', 'onboarding@resend.dev')
  mocks.query.mockResolvedValue({ rowCount: 1, rows: [{ eligible: true }] })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
    message: 'You can only send testing emails to your own email address (private@example.test).',
  }, { status: 403 })))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await expect(requestEmailCode('reset', 'customer@example.test')).resolves.toEqual({
      message: expect.stringMatching(/If this address is eligible/), retryAfter: 60,
    })
    await mocks.after.mock.calls[0][0]()
    expect(log).toHaveBeenCalledExactlyOnceWith('Customer code delivery failed', {
      status: 403, reason: 'test_sender_recipient_restricted',
    })
    const [, args] = mocks.query.mock.calls[1]
    expect(mocks.query).toHaveBeenLastCalledWith(expect.stringContaining('AND code_hash=$4'), args)
  } finally {
    log.mockRestore()
  }
})

it('uses Vercel caller metadata, grouping IPv6 networks and rejecting malformed addresses', async () => {
  vi.stubEnv('VERCEL', '1')
  mocks.headers.mockReturnValue(new Headers({ 'x-forwarded-for': '192.0.2.128' }))
  await expect(authCallerNetwork()).resolves.toBeNull()
  for (const address of ['2001:0DB8:0:5:0:0:0:1', '2001:db8:0:5::2']) {
    mocks.headers.mockReturnValue(new Headers({ 'x-vercel-forwarded-for': address }))
    await expect(authCallerNetwork()).resolves.toBe('2001:db8:0:5::/64')
  }
  mocks.headers.mockReturnValue(new Headers({ 'x-vercel-forwarded-for': '::ffff:192.0.2.128' }))
  await expect(authCallerNetwork()).resolves.toBe('192.0.2.128')
  mocks.headers.mockReturnValue(new Headers({ 'x-vercel-forwarded-for': '192.0.2.128, 192.0.2.129' }))
  await expect(authCallerNetwork()).resolves.toBeNull()
})

it('rejects a used code and binds authenticated verification to the customer session', async () => {
  mocks.get.mockReturnValue({ value: 'ff'.repeat(32) })
  mocks.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ expired: false, attempts: 1, used: true }] })
  await expect(verifyEmailCode('reset', 'customer@example.test', '12345678', 'session-one'))
    .resolves.toMatchObject({ verified: false, error: expect.stringContaining('already been used') })
  const boundHash = mocks.query.mock.calls[0][1][2]
  expect(mocks.get).toHaveBeenCalledWith('reserba-customer-account-password')
  const query = vi.fn().mockResolvedValue({ rowCount: 0 })
  const client = { query } as unknown as PoolClient
  await expect(consumeVerifiedEmail(client, 'reset', 'customer@example.test', 'session-two')).resolves.toBe(false)
  expect(query.mock.calls[0][1][2]).not.toBe(boundHash)
  await expect(consumeVerifiedEmail(client, 'reset', 'customer@example.test')).resolves.toBe(false)
  expect(mocks.get).toHaveBeenLastCalledWith('reserba-customer-reset')
  expect(query.mock.calls[1][1][2]).not.toBe(boundHash)
})
