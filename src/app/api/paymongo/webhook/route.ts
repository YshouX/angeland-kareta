import { handlePaidCheckout } from '@/lib/customer/checkout-payments'
import { boundedBody } from '@/lib/customer/payment-proof'
import { checkoutConfig, signedPayMongoEvent } from '@/lib/customer/paymongo'

export async function POST(request: Request) {
  const config = checkoutConfig()
  if (!config) return Response.json({ received: false }, { status: 404 })
  const signature = request.headers.get('paymongo-signature') ?? request.headers.get('x-paymongo-signature')
  if (!signature) return Response.json({ received: false }, { status: 400 })
  const body = await boundedBody(request, 256 * 1024).catch(() => null)
  const event = body && signedPayMongoEvent(body, signature, config.webhookSecret, config.live)
  if (!event) return Response.json({ received: false }, { status: 400 })
  if (event.type === 'checkout_session.payment.paid') {
    if (!event.checkoutId) return Response.json({ received: false }, { status: 400 })
    try {
      await handlePaidCheckout(config, event.checkoutId)
    } catch (error) {
      console.error('PayMongo checkout reconciliation failed', error instanceof Error ? error.name : '')
      return Response.json({ received: false }, { status: 503 })
    }
  }
  return Response.json({ received: true })
}
