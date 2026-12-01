import { describe, expect, it } from 'vitest'
import { customerHref, readCustomerFilters } from './customer-filters'
import { bookingUrl, readBookingFilters } from '@/app/admin/reservations/booking-filters'

describe('Administrator Customer filters', () => {
  it('sanitizes and preserves search, status, sign-in method, and pagination', () => {
    const filters = readCustomerFilters({ q: ' Taylor & Co ', method: 'google', status: 'disabled', page: '2' })
    expect(customerHref(filters, '9007199254740993')).toBe('/admin/customers?q=Taylor+%26+Co&status=disabled&method=google&page=2&customer=9007199254740993')
    expect(readCustomerFilters({ method: 'other', status: 'locked', page: '-1', q: ['invalid'] }))
      .toEqual({ q: '', status: '', method: '', page: 1 })
  })

  it('preserves all-status Reservation links only for a valid customer', () => {
    const filters = readBookingFilters({ customer: '9007199254740993', status: 'all', q: 'RES/A_1' })
    expect(bookingUrl(filters)).toBe('/admin/reservations?status=all&customer=9007199254740993&q=RES%2FA_1')
    expect(readBookingFilters({ customer: 'invalid', status: 'all' })).toEqual({ status: 'pending', q: '', page: 1 })
  })
})
