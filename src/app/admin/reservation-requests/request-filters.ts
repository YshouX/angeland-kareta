import { facilityId } from '@/lib/customer/facility-options'
import { requestLabels, type RequestType } from '@/lib/customer/reservation-options'

export const path = '/admin/reservation-requests'
export const statuses = ['pending', 'approved', 'rejected', 'withdrawn'] as const
type Status = (typeof statuses)[number]
export type Filters = { q: string; status: Status | ''; type: RequestType | ''; page: number }

export function readRequestFilters(params: Record<string, string | string[] | undefined>): Filters {
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : ''
  return {
    q,
    status: statuses.find(status => status === params.status) ?? '',
    type: typeof params.type === 'string' && Object.hasOwn(requestLabels, params.type) ? params.type as RequestType : '',
    page: typeof params.page === 'string' && /^\d{1,8}$/.test(params.page) ? Math.max(1, Number(params.page)) : 1,
  }
}

export function requestUrl(filters: Partial<Filters> = {}, changes: Partial<Filters & { review: string }> = {}) {
  const query = new URLSearchParams()
  const values = { ...filters, ...changes }
  for (const key of ['q', 'status', 'type', 'page', 'review'] as const) {
    if (values[key] && (key !== 'page' || values.page !== 1)) query.set(key, String(values[key]))
  }
  return query.size ? path + '?' + query : path
}

export function requestReference(value: unknown) {
  if (typeof value !== 'string') return null
  const [type, rawId, extra] = value.split('-')
  const id = facilityId(rawId)
  if (extra !== undefined || !id || !Object.hasOwn(requestLabels, type)) return null
  return { type: type as RequestType, id }
}
