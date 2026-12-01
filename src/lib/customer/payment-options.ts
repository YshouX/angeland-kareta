import { dateLabel, validDate, type SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from './facility-options'
import { payMongo } from './balance'

export const paymentsPath = '/customer/payments'
export const manualCashSource = 'manual_cash'
export const sandboxCheckoutSource = 'paymongo_test'
export const paymentTypes: Record<string, string> = {
  reservation_down_payment: 'Down payment', reservation_balance_payment: 'Remaining balance',
  reservation_full_payment: 'Full payment', extension: 'Extension',
}
export const paymentMethods = { paymongo: 'PayMongo', wallet: 'E-wallet', cash: 'Cash' } as const
export const transactionStatuses = {
  review: 'Awaiting Verification', processing: 'Processing', verified: 'Verified', paid: 'Paid',
  rejected: 'Rejected', failed: 'Failed', cancelled: 'Cancelled', refunded: 'Refunded',
} as const
export type PaymentMethod = keyof typeof paymentMethods
export type TransactionStatus = keyof typeof transactionStatuses
export const eWalletAliases = ['gcash', 'maya', 'paymaya', 'e_wallet', 'ewallet', 'manual_ewallet', 'manual_e_wallet'] as const

export const normalizeMethod = (method: string) => method.trim().toLowerCase().replace(/[\s-]+/g, '_')

type MethodRecord = { paymentMethod: string; verificationSource: string | null }
type Transaction = MethodRecord & { paymentStatus: string }

export function methodLabel(record: MethodRecord) {
  if (payMongo(record.paymentMethod, record.verificationSource)) return 'PayMongo'
  const method = normalizeMethod(record.paymentMethod)
  if (method === 'gcash') return 'GCash'
  if (method === 'maya' || method === 'paymaya') return 'Maya'
  if (method === 'cash') return 'Cash'
  if (eWalletAliases.some(alias => alias === method)) return 'E-wallet'
  return method.replace(/_/g, ' ')
}

export function transactionStatus(record: Transaction): TransactionStatus {
  const provider = payMongo(record.paymentMethod, record.verificationSource)
  switch (record.paymentStatus) {
    case 'pending': return provider ? 'processing' : 'review'
    case 'verified': return provider ? 'paid' : 'verified'
    case 'rejected': return provider ? 'failed' : 'rejected'
    case 'refunded': return 'refunded'
    default: return 'cancelled'
  }
}

// Customer labels describe what has happened. Keep the shared status keys and Admin labels.
export const customerPaymentLabels = {
  cashDue: 'Cash due at resort',
  review: 'Payment under review',
  confirmed: 'Payment confirmed',
  proofRejected: 'Proof of payment not accepted',
  rejected: 'Payment not accepted',
  fullyPaid: 'Fully paid',
  partiallyPaid: 'Partially paid',
  remaining: 'Remaining balance',
  confirmedTotal: 'Confirmed payments',
}

export const customerPaymentFilterLabels = {
  ...transactionStatuses,
  review: 'Cash due or under review',
  verified: customerPaymentLabels.confirmed,
  rejected: customerPaymentLabels.rejected,
}

export function customerTransactionLabel(record: Transaction, hasProof = false) {
  const status = transactionStatus(record)
  if (status === 'review') return methodLabel(record) === 'Cash' ? customerPaymentLabels.cashDue : customerPaymentLabels.review
  if (status === 'verified' || (status === 'paid' && record.verificationSource === sandboxCheckoutSource)) return customerPaymentLabels.confirmed
  if (status === 'rejected') return hasProof ? customerPaymentLabels.proofRejected : customerPaymentLabels.rejected
  return transactionStatuses[status]
}

export type PaymentFilters = {
  tab: 'transactions' | 'balances'; q: string; method: PaymentMethod | ''; status: TransactionStatus | '';
  from: string; to: string; page: number; reservation?: string
}
export const emptyPaymentFilters: PaymentFilters = { tab: 'transactions', q: '', method: '', status: '', from: '', to: '', page: 1 }

export function readPaymentFilters(params: SearchParams): PaymentFilters {
  if (params.tab === 'balances') return { ...emptyPaymentFilters, tab: 'balances' }
  const text = (value: unknown) => typeof value === 'string' ? value : ''
  const method = text(params.method)
  const status = text(params.status)
  const from = validDate(params.from) ? params.from : ''
  const to = from && validDate(params.to) && params.to >= from ? params.to : from
  const page = text(params.page)
  return {
    ...emptyPaymentFilters, from, to, q: text(params.q).trim().slice(0, 100).replaceAll('\0', ''),
    method: Object.hasOwn(paymentMethods, method) ? method as PaymentMethod : '',
    status: Object.hasOwn(transactionStatuses, status) ? status as TransactionStatus : '',
    page: /^[1-9]\d{0,5}$/.test(page) ? Number(page) : 1,
    reservation: facilityId(params.reservation)?.toString(),
  }
}

export function paymentHref(filters: PaymentFilters = emptyPaymentFilters, panel?: { payment: string } | { pay: string }) {
  const params = new URLSearchParams()
  if (filters.tab === 'balances') params.set('tab', 'balances')
  if (filters.q) params.set('q', filters.q)
  if (filters.method) params.set('method', filters.method)
  if (filters.status) params.set('status', filters.status)
  if (filters.from) params.set('from', filters.from)
  if (filters.to && filters.to !== filters.from) params.set('to', filters.to)
  if (filters.page > 1) params.set('page', String(filters.page))
  if (filters.reservation) params.set('reservation', filters.reservation)
  if (panel) for (const [key, value] of Object.entries(panel)) params.set(key, value)
  return paymentsPath + (params.size ? '?' + params : '')
}

export function rangeCaption({ from, to }: Pick<PaymentFilters, 'from' | 'to'>, placeholder: string) {
  if (!from) return placeholder
  return to && to !== from ? dateLabel(from) + ' – ' + dateLabel(to) : dateLabel(from)
}

export const proofByteLimit = 4 * 1024 * 1024
export function amountInCents(value: unknown) {
  if (typeof value !== 'string' || !/^\d{1,10}(\.\d{1,2})?$/.test(value.trim())) return null
  const [whole, fraction = ''] = value.trim().split('.')
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'))
  return cents > 0 ? cents : null
}
export const decimalAmount = (amount: bigint) => (amount / BigInt(100)).toString() + '.' + String(amount % BigInt(100)).padStart(2, '0')

export function manualReference(value: unknown) {
  if (typeof value !== 'string') return null
  const ref = value.trim()
  return /^[a-z\d][a-z\d ._/-]{2,79}$/i.test(ref) && ref.replace(/[^a-z\d]/gi, '').length >= 3 ? ref.toUpperCase() : null
}

export const paymentReference = (record: { id: bigint | string; referenceNumber: string | null }) =>
  record.referenceNumber?.trim() || 'PAY-' + record.id
