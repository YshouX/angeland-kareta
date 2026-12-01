import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { consumeVerifiedEmail, requestEmailCode, verifyEmailCode } from './challenge'
import type { PoolClient } from 'pg'

const mocks = vi.hoisted(() => ({ query: vi.fn(), set: vi.fn(), get: vi.fn(), after: vi.fn(), reserveAttempt: vi.fn() }))
vi.mock('@/lib/admin/database', () => ({ adminDatabase: () => ({ query: mocks.query }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ set: mocks.set, get: mocks.get }) }))
vi.mock('next/server', () => ({ after: mocks.after }))
vi.mock('./identity', async importOriginal => ({
  ...await importOriginal<typeof import('./identity')>(),
  reserveAttempt: mocks.reserveAttempt,
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.reserveAttempt.mockResolvedValue(true)
  vi.stubEnv('DATABASE_URL', 'postgresql://test.invalid')
  vi.stubEnv('CUSTOMER_CODE_SECRET', 'x'.repeat(32))
  vi.stubEnv('RESEND_API_KEY', 'fixture-key')
  vi.stubEnv('CUSTOMER_EMAIL_FROM', 'test@localhost.invalid')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('removes the failed challenge and reports a sending error without setting a verification cookie', async () => {
  mocks.query.mockResolvedValue({ rowCount: 1 })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 403 })))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const result = await requestEmailCode('registration', 'customer@example.test')
    expect(result.error).toMatch(/could not send/)
    expect(mocks.set).not.toHaveBeenCalled()
    expect(mocks.query).toHaveBeenLastCalledWith(expect.stringContaining('DELETE FROM public.tblcustomer_auth_challenges'), [
      'registration', 'customer@example.test', expect.stringMatching(/^[a-f0-9]{64}$/),
    ])
  } finally {
    log.mockRestore()
  }
})

it('returns a specific expiry message for a code tied to this browser', async () => {
  mocks.get.mockReturnValue({ value: 'ff'.repeat(32) })
  mocks.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ expired: true, attempts: 0, used: false }] })
  await expect(verifyEmailCode('registration', 'customer@example.test', '12345678'))
    .resolves.toEqual({ verified: false, error: 'This code has expired. Request a new code.' })
})

it('keeps the password reset response neutral for unknown addresses', async () => {
  mocks.query.mockResolvedValue({ rowCount: 1, rows: [{ eligible: false }] })
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  await expect(requestEmailCode('reset', 'customer@example.test')).resolves.toEqual({
    message: expect.stringMatching(/If this address is eligible/), retryAfter: 60,
  })
  expect(mocks.set).toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
  expect(mocks.after).not.toHaveBeenCalled()
})

it('returns the remaining cooldown and resumes a browser-bound recovery without sending again', async () => {
  mocks.get.mockReturnValue({ value: 'ab'.repeat(32) })
  mocks.reserveAttempt.mockResolvedValueOnce(false)
  mocks.query.mockResolvedValueOnce({ rows: [{ seconds: 24, can_verify: true }] })
  await expect(requestEmailCode('reset', 'customer@example.test')).resolves.toEqual({
    error: 'Wait before requesting another code.', retryAfter: 24, canVerify: true,
  })
  expect(mocks.query).toHaveBeenCalledOnce()
  expect(mocks.after).not.toHaveBeenCalled()
  expect(mocks.set).not.toHaveBeenCalled()
})

it('reports a Resend test-sender rejection privately and replaces the rejected code hash', async () => {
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
    expect(log).toHaveBeenCalledExactlyOnceWith('Password reset code rejected by email provider', {
      status: 403, reason: 'test_sender_recipient_restricted',
    })
    const [, args] = mocks.query.mock.calls[0]
    expect(mocks.query).toHaveBeenLastCalledWith(expect.stringContaining('SET code_hash=$5'), args.slice(0, 5))
    expect(args[3]).not.toBe(args[4])
  } finally {
    log.mockRestore()
  }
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
