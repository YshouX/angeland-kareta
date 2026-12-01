import { describe, expect, it } from 'vitest'
import { adminPaymentHref, readAdminPaymentFilters } from './payment-filters'

describe('Admin Payments URL filters', () => {
  it('validates status, method and dates and encodes references literally', () => {
    const filters = readAdminPaymentFilters({ q: ' Reyes & Co ', method: 'wallet', status: 'pending', from: '2026-11-24', to: '2026-11-25' })
    expect(adminPaymentHref(filters)).toBe('/admin/payment-reviews?q=Reyes+%26+Co&status=pending&method=wallet&from=2026-11-24&to=2026-11-25')
    expect(readAdminPaymentFilters({ method: 'other', status: 'failed', page: '-1', from: '2026-11-24', to: '2026-11-20' }))
      .toMatchObject({ method: '', status: '', page: 1, from: '2026-11-24', to: '' })
  })

  it('keeps search and pagination on the balance tab and removes transaction filters', () => {
    const filters = readAdminPaymentFilters({ tab: 'balances', method: 'cash', status: 'verified', q: 'RES-3', page: '2' })
    expect(adminPaymentHref(filters, { payment: '9007199254740993' })).toBe('/admin/payment-reviews?tab=balances&q=RES-3&page=2&payment=9007199254740993')
    expect(adminPaymentHref(filters, { reservation: 'invalid' })).toBe('/admin/payment-reviews?tab=balances&q=RES-3&page=2')
  })
})
