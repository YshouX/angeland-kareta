import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { checkoutConfig, checkoutOutcome, hostedCheckoutUrl, signedPayMongoEvent, type Resource } from './paymongo'

const time = 1795255200
const key = 'fixture-secret'
const signed = (data: Buffer) => 't=' + time + ',te=' + createHmac('sha256', key).update(time + '.').update(data).digest('hex') + ',li='
const event = Buffer.from(JSON.stringify({ data: { id: 'evt_test', attributes: {
  type: 'checkout_session.payment.paid', livemode: false, data: { id: 'cs_test', attributes: {} },
} } }))

describe('PayMongo checkout security', () => {
  it('requires Vercel Preview, the Neon demo database, the target reservation, and test credentials', () => {
    const preview = {
      VERCEL: '1', VERCEL_ENV: 'preview', PAYMONGO_ALLOW_TEST_PAYMENTS: 'true',
      AUTH_URL: 'https://preview.example.test', PAYMONGO_DEMO_RESERVATION_REFERENCE: 'RES-DEMO',
      DATABASE_URL: 'postgresql://demo@ep-example.ap-southeast-1.aws.neon.tech/angeland_demo?sslmode=require',
      PAYMONGO_SECRET_KEY: 'sk_test_fixture', PAYMONGO_WEBHOOK_SECRET: key,
    }
    try {
      for (const [name, value] of Object.entries(preview)) vi.stubEnv(name, value)
      expect(checkoutConfig()).toMatchObject({ origin: preview.AUTH_URL, reference: 'RES-DEMO', live: false })
      for (const [name, value] of Object.entries({
        VERCEL: '', VERCEL_ENV: 'production', PAYMONGO_ALLOW_TEST_PAYMENTS: 'false',
        AUTH_URL: 'http://localhost:3000', PAYMONGO_DEMO_RESERVATION_REFERENCE: '',
        DATABASE_URL: preview.DATABASE_URL.replace('/angeland_demo', '/angeland'),
        PAYMONGO_SECRET_KEY: 'sk_live_fixture', PAYMONGO_WEBHOOK_SECRET: '',
      })) {
        vi.stubEnv(name, value)
        expect(checkoutConfig()).toBeNull()
        vi.stubEnv(name, preview[name as keyof typeof preview])
      }
      vi.stubEnv('DATABASE_URL', preview.DATABASE_URL.replace('.neon.tech', '.neon.tech.example.test'))
      expect(checkoutConfig()).toBeNull()
    } finally {
      vi.unstubAllEnvs()
    }
  })
  it('requires the signed raw body, matching mode, and a fresh timestamp', () => {
    expect(signedPayMongoEvent(event, signed(event), key, false, time * 1000)).toEqual({
      type: 'checkout_session.payment.paid', checkoutId: 'cs_test',
    })
    expect(signedPayMongoEvent(event, signed(event), key, true, time * 1000)).toBeNull()
    expect(signedPayMongoEvent(Buffer.concat([event, Buffer.from(' ')]), signed(event), key, false, time * 1000)).toBeNull()
    expect(signedPayMongoEvent(event, signed(event), key, false, (time + 301) * 1000)).toBeNull()
  })

  it('reads the signed hosted-checkout delivery envelope', () => {
    const delivery = Buffer.from(JSON.stringify({ event_type: 'send.webhook', data: {
      type: 'checkout_session.payment.paid', livemode: false, data: { id: 'cs_test', attributes: {} },
    } }))
    expect(signedPayMongoEvent(delivery, signed(delivery), key, false, time * 1000)?.checkoutId).toBe('cs_test')
  })

  it('accepts only the hosted checkout origin for redirects', () => {
    expect(hostedCheckoutUrl({ id: 'cs_test', attributes: { checkout_url: 'https://checkout.paymongo.com/cs_test' } })).toBeTruthy()
    expect(hostedCheckoutUrl({ id: 'cs_test', attributes: { checkout_url: 'https://checkout.paymongo.com.invalid/cs_test' } })).toBeNull()
  })

  it('credits only a verified settlement of the same amount, currency, and provider mode', () => {
    const payment = { id: 'pay_test', attributes: { status: 'paid', currency: 'PHP', livemode: false, amount: 50000, paid_at: time } }
    const session = { id: 'cs_test', attributes: { status: 'active', livemode: false, payments: [payment] } }
    expect(checkoutOutcome(session, '500.00', false)).toEqual({ status: 'verified', reference: 'pay_test', paidAt: new Date(time * 1000) })
    expect(() => checkoutOutcome(session, '499.00', false)).toThrow()
    expect(() => checkoutOutcome(session, '500.00', true)).toThrow()
    payment.attributes.currency = 'USD'
    expect(() => checkoutOutcome(session, '500.00', false)).toThrow()
  })

  it('keeps a retryable failure pending until the checkout expires', () => {
    const failed = { id: 'cs_test', attributes: { status: 'active', livemode: false, payments: [{ id: 'pay_failed', attributes: { status: 'failed' } }] } }
    expect(checkoutOutcome(failed, '500.00', false)).toEqual({ status: 'pending', failed: true })
    const expired: Resource = { ...failed, attributes: { ...failed.attributes, status: 'expired' } }
    expect(checkoutOutcome(expired, '500.00', false)).toEqual({ status: 'rejected' })
    expect(checkoutOutcome({ ...expired, attributes: { ...expired.attributes, payments: [] } }, '500.00', false)).toEqual({ status: 'voided' })
  })
})
