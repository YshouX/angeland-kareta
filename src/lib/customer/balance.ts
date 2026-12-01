type Charge = { amount: string; currency: string }
type Payment = Charge & { status: string; method: string; source?: string | null; reference?: string | null }

const cents = (value: string) => BigInt(value.replace('.', ''))
export const payMongo = (method: string, source?: string | null) => [method,source].some(value => value?.trim().toLowerCase() === 'paymongo')

export function unpaidBalance(charges: Charge[], payments: Payment[]) {
  if (!charges.length || charges.some(row => row.currency.trim() !== 'PHP')) return null
  const received = verifiedPayments(payments)
  if (received === null) return null
  const quoted = charges.reduce((sum,row) => sum + cents(row.amount),BigInt(0))
  return received >= quoted ? BigInt(0) : quoted - received
}

export function verifiedPayments(payments: Payment[]) {
  const refs = new Map<string, bigint>()
  let received = BigInt(0)
  for (const payment of payments) {
    if (payment.status !== 'verified') continue
    if (payment.currency.trim() !== 'PHP') return null
    const amount = cents(payment.amount)
    const ref = payMongo(payment.method,payment.source) ? payment.reference?.trim() : ''
    if (ref) {
      const previous = refs.get(ref)
      if (previous !== undefined && previous !== amount) return null
      if (previous !== undefined) continue
      refs.set(ref,amount)
    }
    received += amount
  }
  return received
}

export function paymentProgressPercent(total: bigint | null, amount: bigint | null) {
  if (total === null || amount === null) return null
  if (total <= 0 || amount <= 0) return 0
  if (amount >= total) return 100
  return Number(amount * BigInt(10_000) / total) / 100
}

export function pesos(value: bigint) {
  return '₱' + new Intl.NumberFormat('en-PH').format(value / BigInt(100)) + '.' + String(value % BigInt(100)).padStart(2,'0')
}
