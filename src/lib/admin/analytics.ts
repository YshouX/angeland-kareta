import { requireAdministrator } from './auth'
import { customerDb } from '@/lib/customer/db'
import { loadReportFacilities } from './report-facilities'
import { analyticsPeriod, type AnalyticsQuery } from './analytics-filters'
import type { AnalyticsScope } from './analytics-sql'
import { analyticsBookings, analyticsCollected, analyticsOutstanding } from './analytics-financial'
import { analyticsTourism } from './analytics-tourism'
import { analyticsUtilization } from './analytics-utilization'

export async function loadAnalytics(query: AnalyticsQuery) {
  await requireAdministrator()
  const period = analyticsPeriod(query)
  const category = query.category
  const facilities = category ? (await loadReportFacilities())
    .filter(facility => (facility.category ?? 'other') === category).map(facility => BigInt(facility.id)) : null
  const scope: AnalyticsScope = { query, period, facilities }
  const kind = query.tab === 'reports' ? query.report : query.tab
  const snapshot = await customerDb().$transaction(async tx => {
    switch (kind) {
      case 'overview':
        return { kind, bookings: await analyticsBookings(tx, scope), revenue: await analyticsCollected(tx, scope),
          tourism: await analyticsTourism(tx, scope, false), utilization: await analyticsUtilization(tx, scope) }
      case 'reservations':
        return { kind, bookings: await analyticsBookings(tx, scope) }
      case 'revenue':
        return { kind, revenue: await analyticsCollected(tx, scope), outstanding: await analyticsOutstanding(tx, scope) }
      case 'tourists':
        return { kind, tourism: await analyticsTourism(tx, scope, true) }
      case 'facilities':
        return { kind, utilization: await analyticsUtilization(tx, scope) }
    }
  }, { isolationLevel: 'RepeatableRead', timeout: 25_000 })
  return { ...snapshot, period, updatedAt: new Date() }
}

export type AnalyticsData = Awaited<ReturnType<typeof loadAnalytics>>
