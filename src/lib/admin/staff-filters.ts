import { facilityId } from '@/lib/customer/facility-options'
import type { SearchParams } from './report-filters'

export type StaffFilters = { q: string; status: '' | 'active' | 'disabled'; role: string; page: number }
export const allStaff: StaffFilters = { q: '', status: '', role: '', page: 1 }
export const staffManagementPath = '/admin/staff-management'

export function readStaffFilters(params: SearchParams): StaffFilters {
  return {
    q: typeof params.q === 'string' ? params.q.trim().replaceAll('\0', '').slice(0, 100) : '',
    status: params.status === 'active' || params.status === 'disabled' ? params.status : '',
    role: facilityId(params.role)?.toString() ?? '',
    page: typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1,
  }
}

export function staffHref(filters: StaffFilters, detail?: { staff?: string; add?: string }) {
  const query = new URLSearchParams()
  for (const key of ['q', 'status', 'role'] as const) if (filters[key]) query.set(key, filters[key])
  if (filters.page > 1) query.set('page', String(filters.page))
  if (detail?.staff) query.set('staff', detail.staff)
  if (detail?.add) query.set('add', detail.add)
  return staffManagementPath + (query.size ? '?' + query : '')
}
