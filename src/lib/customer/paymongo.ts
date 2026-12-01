import { createHmac, timingSafeEqual } from 'node:crypto'
import { amountInCents } from './payment-options'

export type CheckoutConfig = { secret: string; webhookSecret: string; origin: string; reference: string; live: false }
type Json = Record<string, unknown>
export type Resource = { id: string; attributes: Json }
const sessionPattern = /^cs_[a-zA-Z0-9]{1,110}$/
const paymentPattern = /^pay_[a-zA-Z0-9]{1,110}$/
export const jsonObject = (value: unknown): Json | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Json : null

export function resource(value: unknown): Resource | null {
  const row = jsonObject(value)
  const attributes = jsonObject(row?.attributes)
  return row && typeof row.id === 'string' && attributes ? { id: row.id, attributes } : null
}

export function paymentOrigin() {
  try {
    const url = new URL(process.env.AUTH_URL ?? '')
    if (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
      return url.origin
    }
  } catch { /* Configure a canonical origin to enable hosted checkout. */ }
  return null
}

export function checkoutConfig(): CheckoutConfig | null {
  if (process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'preview' || process.env.PAYMONGO_ALLOW_TEST_PAYMENTS !== 'true') return null
  const secret = process.env.PAYMONGO_SECRET_KEY?.trim()
  const webhookSecret = process.env.PAYMONGO_WEBHOOK_SECRET?.trim()
  const reference = process.env.PAYMONGO_DEMO_RESERVATION_REFERENCE?.trim()
  const origin = paymentOrigin()
  if (!secret || !/^sk_test_[a-zA-Z0-9_-]+$/.test(secret) || !webhookSecret || !reference || !origin?.startsWith('https://')) return null
  try {
    const db = new URL(process.env.DATABASE_URL ?? '')
    if (!['postgres:', 'postgresql:'].includes(db.protocol) || !db.hostname.endsWith('.neon.tech') || db.pathname !== '/angeland_demo') return null
  } catch {
    return null
  }
  return { secret, webhookSecret, origin, reference, live: false }
}

export function signedPayMongoEvent(body: Buffer, signature: string, secret: string, live: boolean, now = Date.now()) {
  const parts = new Map<string, string>()
  for (const pair of signature.split(',')) {
    const [key, value] = pair.trim().split('=')
    if (parts.has(key) || value === undefined) return null
    parts.set(key, value)
  }
  const timestamp = parts.get('t') ?? ''
  const digest = parts.get(live ? 'li' : 'te') ?? ''
  if (!/^\d{10,11}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300 || !/^[a-fA-F0-9]{64}$/.test(digest)) return null
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(body).digest()
  if (!timingSafeEqual(expected, Buffer.from(digest, 'hex'))) return null
  try {
    const payload = jsonObject(JSON.parse(body.toString('utf8')))
    const envelope = resource(payload?.data)
    const event = envelope?.attributes ?? (payload?.event_type === 'send.webhook' ? jsonObject(payload.data) : null)
    const session = resource(event?.data)
    if (!event || event.livemode !== live || typeof event.type !== 'string') return null
    return { type: event.type, checkoutId: session && sessionPattern.test(session.id) ? session.id : null }
  } catch {
    return null
  }
}

export function hostedCheckoutUrl(session: Resource) {
  try {
    const value = session.attributes.checkout_url
    if (typeof value !== 'string') return null
    const url = new URL(value)
    return url.origin === 'https://checkout.paymongo.com' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export function checkoutOutcome(session: Resource, amount: string, live: boolean) {
  if (session.attributes.livemode !== live) throw new Error('Checkout environment mismatch.')
  const rows = session.attributes.payments
  if (!Array.isArray(rows)) throw new Error('Missing checkout payments.')
  const transactions = rows.map(resource)
  const paid = transactions.find(payment => payment?.attributes.status === 'paid')
  if (paid) {
    if (!paymentPattern.test(paid.id) || paid.attributes.currency !== 'PHP' ||
      typeof paid.attributes.amount !== 'number' || !Number.isSafeInteger(paid.attributes.amount) ||
      BigInt(paid.attributes.amount) !== amountInCents(amount) || paid.attributes.livemode !== live) {
      throw new Error('Checkout amount, currency, or mode did not match the recorded payment.')
    }
    const timestamp = paid.attributes.paid_at
    return { status: 'verified' as const, reference: paid.id, paidAt: typeof timestamp === 'number' && timestamp > 0
      && Number.isFinite(+new Date(timestamp * 1000)) ? new Date(timestamp * 1000) : new Date() }
  }
  const intent = jsonObject(jsonObject(session.attributes.payment_intent)?.attributes)
  const failed = transactions.some(payment => payment?.attributes.status === 'failed') || !!intent?.last_payment_error
  if (session.attributes.status === 'expired') return { status: failed ? 'rejected' as const : 'voided' as const }
  if (session.attributes.status !== 'active') throw new Error('Unknown checkout state.')
  return { status: 'pending' as const, failed }
}

async function providerRequest(config: CheckoutConfig, route: string, init: RequestInit = {}) {
  const response = await fetch('https://api.paymongo.com/v1/checkout_sessions' + route, {
    ...init, cache: 'no-store', redirect: 'error',
    headers: { 'Authorization': 'Basic ' + Buffer.from(config.secret + ':').toString('base64'), ...init.headers },
    signal: AbortSignal.timeout(4500),
  })
  if (!response.ok) throw new Error('PayMongo returned ' + response.status)
  const result = resource(jsonObject(await response.json())?.data)
  if (!result || !sessionPattern.test(result.id) || result.attributes.livemode !== config.live) {
    throw new Error('PayMongo returned an invalid checkout session.')
  }
  return result
}

export function matchCheckoutOrder(session: Resource, paymentId: bigint | string) {
  if (session.attributes.reference_number !== 'RESERBA-PAY-' + paymentId) throw new Error('Checkout order reference mismatch.')
}

export async function createCheckout(config: CheckoutConfig, order: { id: string; amount: bigint; reservation: string; label: string; createdAt: Date }) {
  const url = config.origin + '/customer/payments?payment=' + order.id
  return providerRequest(config, '', {
    method: 'POST', headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': 'tara-preview-' + order.id + '-' + +order.createdAt,
    },
    body: JSON.stringify({ data: { attributes: {
      line_items: [{ name: order.label + ' · ' + order.reservation, currency: 'PHP', amount: Number(order.amount), quantity: 1 }],
      payment_method_types: ['qrph'], description: 'Tara Kareta test payment · ' + order.reservation,
      reference_number: 'RESERBA-PAY-' + order.id, success_url: url, cancel_url: url, send_email_receipt: false,
    } } }),
  })
}

export async function retrieveCheckout(config: CheckoutConfig, id: string, expire = false) {
  if (!sessionPattern.test(id)) throw new Error('Invalid checkout reference.')
  const result = await providerRequest(config, '/' + id + (expire ? '/expire' : ''), expire ? { method: 'POST' } : {})
  if (result.id !== id) throw new Error('Checkout reference did not match.')
  return result
}
