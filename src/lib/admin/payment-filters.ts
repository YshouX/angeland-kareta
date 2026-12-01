import { facilityId } from '@/lib/customer/facility-options'
import { validDate, type SearchParams } from './report-filters'

export const adminPaymentsPath = '/admin/payment-reviews'
export const reviewStatuses = { pending: 'Pending Review', verified: 'Verified', rejected: 'Rejected' } as const
export const reviewMethods = { cash: 'Cash', wallet: 'E-wallet' } as const
export type PaymentTab = 'transactions' | 'balances'
export type AdminPaymentFilters = {
  tab: PaymentTab; q: string; status: keyof typeof reviewStatuses | ''; method: keyof typeof reviewMethods | ''
  from: string; to: string; page: number
}
export const defaultAdminPaymentFilters: AdminPaymentFilters = {
  tab: 'transactions', q: '', status: '', method: '', from: '', to: '', page: 1,
}

export function readAdminPaymentFilters(params: SearchParams): AdminPaymentFilters {
  const tab = params.tab === 'balances' ? 'balances' : 'transactions'
  const q = typeof params.q === 'string' ? params.q.replaceAll('\0', '').trim().slice(0, 100) : ''
  const page = typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1
  if (tab === 'balances') return { ...defaultAdminPaymentFilters, tab, q, page }
  const from = validDate(params.from) ? params.from : ''
  const to = validDate(params.to) && params.to >= from ? params.to : ''
  return {
    tab, q, page, from, to,
    status: params.status === 'pending' || params.status === 'verified' || params.status === 'rejected'
      ? params.status : params.view === 'queue' ? 'pending' : '',
    method: params.method === 'cash' || params.method === 'wallet' ? params.method : '',
  }
}

export function adminPaymentHref(filters: AdminPaymentFilters, panel?: { payment: string } | { reservation: string }) {
  const query = new URLSearchParams()
  if (filters.tab === 'balances') query.set('tab', filters.tab)
  for (const key of ['q', 'status', 'method', 'from', 'to'] as const) {
    if (filters[key]) query.set(key, filters[key])
  }
  if (filters.page > 1) query.set('page', String(filters.page))
  if (panel) for (const [key, value] of Object.entries(panel)) {
    if (facilityId(value)) query.set(key, value)
  }
  return adminPaymentsPath + (query.size ? '?' + query : '')
}
