import { dateOffset, manilaDate, rangeError, type SearchParams } from './report-filters'
import { facilityId } from '@/lib/customer/facility-options'

export const auditRoles = { administrator: 'Administrator', staff: 'Staff', customer: 'Customer', system: 'System' } as const
export const auditModules = { authentication: 'Authentication', reservations: 'Reservations', payments: 'Payments', customers: 'Customers',
  facilities: 'Facilities', website: 'Website', staff: 'Staff Management', settings: 'Settings', database: 'Database', system: 'Other activity' } as const
export const auditResults = { successful: 'Successful', failed: 'Failed' } as const
export const auditRanges = { today: 'Today', week: 'Last 7 Days', month: 'Last 30 Days', custom: 'Custom Range' } as const

export type AuditFilters = { q: string; role: keyof typeof auditRoles | ''; module: keyof typeof auditModules | '';
  result: keyof typeof auditResults | ''; range: keyof typeof auditRanges | ''; from: string; to: string; actor: string; page: number }
export const defaultAuditFilters: AuditFilters = { q: '', role: '', module: '', result: '', range: '', from: '', to: '', actor: '', page: 1 }

function option<T extends object>(options: T, value: unknown): Extract<keyof T, string> | '' {
  return typeof value === 'string' && Object.hasOwn(options, value) ? value as Extract<keyof T, string> : ''
}

export function readAuditFilters(params: SearchParams): AuditFilters {
  const range = option(auditRanges, params.range)
  const custom = range === 'custom' && !rangeError(params.from, params.to)
  return {
    q: typeof params.q === 'string' ? params.q.replaceAll('\0', '').trim().slice(0, 100) : '',
    actor: facilityId(params.actor)?.toString() ?? '',
    role: option(auditRoles, params.role), module: option(auditModules, params.module), result: option(auditResults, params.result),
    range: range === 'custom' && !custom ? '' : range,
    from: custom ? params.from as string : '', to: custom ? params.to as string : '',
    page: typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1,
  }
}

export function auditDateWindow(filters: AuditFilters, today = manilaDate()) {
  if (!filters.range) return null
  const days = filters.range === 'week' ? 6 : filters.range === 'month' ? 29 : 0
  const from = filters.range === 'custom' ? filters.from : dateOffset(today, -days)
  const to = filters.range === 'custom' ? filters.to : today
  return { start: new Date(from + 'T00:00:00+08:00'), end: new Date(+new Date(to + 'T00:00:00+08:00') + 86_400_000) }
}

export function auditHref(filters: AuditFilters, activity?: string) {
  const query = new URLSearchParams()
  for (const key of ['q', 'role', 'module', 'result', 'range', 'actor'] as const) if (filters[key]) query.set(key, filters[key])
  if (filters.range === 'custom') { query.set('from', filters.from); query.set('to', filters.to) }
  if (filters.page > 1) query.set('page', String(filters.page))
  if (activity) query.set('activity', activity)
  return '/admin/audit-log' + (query.size ? '?' + query : '')
}
