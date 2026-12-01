import { requireWorkspace } from './staff-auth'
import { adminDatabase } from './database'
import type { ReportFacility } from './report-filters'
import { facilityCategory } from '@/lib/facility-category'

export async function loadReportFacilities(permission: 'dashboard.view' | 'reservations.view' = 'dashboard.view') {
  await requireWorkspace(permission)
  const { rows } = await adminDatabase().query<Omit<ReportFacility, 'category'>>(
    'SELECT id::text, name, facility_type AS type FROM public.tblfacilities ORDER BY name, id',
  )
  return rows.map(row => ({ ...row, category: facilityCategory(row.type) }))
}
