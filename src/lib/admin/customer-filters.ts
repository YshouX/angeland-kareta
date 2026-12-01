import { facilityId } from '@/lib/customer/facility-options'
import type { SearchParams } from './report-filters'

export const customerStatuses = { active: 'Active', disabled: 'Disabled' } as const
export const customerMethods = { password: 'Email & Password', google: 'Google' } as const
export type CustomerFilters = { q: string; status: '' | keyof typeof customerStatuses; method: '' | keyof typeof customerMethods; page: number }

export function readCustomerFilters(query: SearchParams): CustomerFilters {
  return {
    q: typeof query.q === 'string' ? query.q.replaceAll('\0', '').trim().slice(0, 100) : '',
    status: query.status === 'active' || query.status === 'disabled' ? query.status : '',
    method: query.method === 'password' || query.method === 'google' ? query.method : '',
    page: typeof query.page === 'string' && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1,
  }
}

export function customerHref(filters: CustomerFilters, detail?: string) {
  const query = new URLSearchParams()
  for (const key of ['q', 'status', 'method'] as const) {
    if (filters[key]) query.set(key, filters[key])
  }
  if (filters.page > 1) query.set('page', String(filters.page))
  if (detail && facilityId(detail)) query.set('customer', detail)
  return '/admin/customers' + (query.size ? '?' + query : '')
}
