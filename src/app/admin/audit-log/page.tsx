import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import { History } from 'lucide-react'
import { ReservationPanel, ReservationEmpty } from '@/components/admin/reservation-workspace'
import { AdminPagination } from '@/components/admin/data-table'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { auditHref, readAuditFilters } from '@/lib/admin/audit-filters'
import { loadAuditLog } from '@/lib/admin/audit-log'
import { manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'
import { AuditControls } from './audit-controls'
import { AuditDetail, AuditDetailSkeleton } from './audit-detail'
import { AuditTable } from './audit-table'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Audit Log') }
}

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  const filters = readAuditFilters(params)
  const id = facilityId(params.activity)
  const { rows, count, page, pages } = await loadAuditLog(filters)
  const here = { ...filters, page }
  const filtered = here.q || here.module || here.range || here.role || here.result || here.actor
  return <section className="w-full min-w-0" aria-labelledby="admin-page-title">
    <ReservationPanel>
      <AuditControls filters={here} count={count} today={manilaDate()} dialogOpen={!!id}>
        {rows.length ? <AuditTable rows={rows} filters={here} /> : <ReservationEmpty Icon={History}
          title={filtered ? 'No activity matches these filters' : 'No activity recorded yet'}
          description={filtered ? 'Try a different search or clear the filters.' : 'Significant changes will appear here as they are recorded.'} />}
        <AdminPagination page={page} pages={pages} label="Audit log pages" href={next => auditHref({ ...here, page: next })} />
      </AuditControls>
    </ReservationPanel>
    {id && <AdminDetailDialog key={String(id)} close={auditHref(here)} title="Activity details" focusId="audit-results-title"
      description="The recorded action, result, and any available changes.">
      <Suspense fallback={<AuditDetailSkeleton />}><AuditDetail id={id} /></Suspense>
    </AdminDetailDialog>}
  </section>
}
