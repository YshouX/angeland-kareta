import { describe, expect, it } from 'vitest'
import { amountInCents, customerPaymentFilterLabels, customerTransactionLabel, decimalAmount, manualReference,
  paymentHref, readPaymentFilters, transactionStatus, transactionStatuses } from './payment-options'
import { bookingPaymentAmount } from './booking-options'

describe('payment filters', () => {
  it('preserves supported filters when opening a transaction', () => {
    const filters = readPaymentFilters({ q: ' Balete ', method: 'wallet', status: 'review', from: '2026-11-05', to: '2026-11-08', page: '2' })
    expect(paymentHref(filters, { payment: '17' })).toBe('/customer/payments?q=Balete&method=wallet&status=review&from=2026-11-05&to=2026-11-08&page=2&payment=17')
  })

  it('rejects unsupported statuses and invalid filter values', () => {
    expect(readPaymentFilters({ status: 'complete', method: 'credit', page: '0', reservation: '-1', q: 'bad\0query' }))
      .toMatchObject({ status: '', method: '', page: 1, reservation: undefined, q: 'badquery' })
  })
})

describe('payment input and statuses', () => {
  it('accepts a custom booking payment from the minimum through the rental total', () => {
    const quote = { total: 250000, depositCents: 50000 }
    expect(bookingPaymentAmount(quote, 'down', '500')).toBe(BigInt(50000))
    expect(bookingPaymentAmount(quote, 'down', '1000.25')).toBe(BigInt(100025))
    expect(bookingPaymentAmount(quote, 'down', '2500')).toBe(BigInt(250000))
    expect(bookingPaymentAmount(quote, 'full', null)).toBe(BigInt(250000))
    for (const amount of ['499.99', '2500.01', '-500', '0', '', '500.001']) {
      expect(bookingPaymentAmount(quote, 'down', amount)).toBeNull()
    }
    expect(bookingPaymentAmount(quote, 'other', '500')).toBeNull()
  })

  it('requires full payment at or below the standard minimum', () => {
    for (const total of [35000, 50000]) {
      const quote = { total, depositCents: total }
      expect(bookingPaymentAmount(quote, 'down', '500')).toBeNull()
      expect(bookingPaymentAmount(quote, 'full', null)).toBe(BigInt(total))
    }
  })

  it('parses peso input into exact centavos and rejects invalid amounts', () => {
    expect(amountInCents('1250.1')).toBe(BigInt(125010))
    expect(decimalAmount(BigInt(125010))).toBe('1250.10')
    for (const input of ['0.00', '-500', '1.001', '1e3', '10000000000.00']) expect(amountInCents(input)).toBeNull()
    expect(manualReference(' gc-220116 ')).toBe('GC-220116')
    expect(manualReference('a--')).toBeNull()
  })

  it('distinguishes provider processing and payment from manual verification', () => {
    const cash = { verificationSource: null, paymentMethod: 'cash' }
    const provider = { ...cash, verificationSource: 'PayMongo' }
    expect(transactionStatus({ ...cash, paymentStatus: 'verified' })).toBe('verified')
    expect(transactionStatus({ ...provider, paymentStatus: 'verified' })).toBe('paid')
    expect(transactionStatus({ ...provider, paymentStatus: 'pending' })).toBe('processing')
    expect(transactionStatus({ ...cash, paymentStatus: 'pending' })).toBe('review')
    expect(transactionStatus({ ...provider, paymentStatus: 'rejected' })).toBe('failed')
    expect(transactionStatus({ ...provider, paymentStatus: 'voided' })).toBe('cancelled')
  })

  it('uses Customer wording without changing transaction or filter classifications', () => {
    const cash = { paymentMethod: 'cash', verificationSource: 'manual_cash', paymentStatus: 'pending' }
    const wallet = { ...cash, paymentMethod: 'gcash', verificationSource: 'manual_ewallet' }
    expect(customerTransactionLabel(cash)).toBe('Cash due at resort')
    expect(customerTransactionLabel(wallet, true)).toBe('Payment under review')
    expect(customerTransactionLabel({ ...wallet, paymentStatus: 'rejected' }, true)).toBe('Proof of payment not accepted')
    expect(customerTransactionLabel({ ...wallet, paymentStatus: 'rejected' })).toBe('Payment not accepted')
    expect(customerTransactionLabel({ ...cash, paymentStatus: 'verified' })).toBe('Payment confirmed')
    expect(customerTransactionLabel({ ...wallet, verificationSource: 'paymongo' })).toBe('Processing')
    expect(customerPaymentFilterLabels[transactionStatus(cash)]).toBe('Cash due or under review')
    expect(transactionStatus(cash)).toBe(transactionStatus(wallet))
    expect(transactionStatuses.review).toBe('Awaiting Verification')
    expect(transactionStatuses.verified).toBe('Verified')
  })
})
