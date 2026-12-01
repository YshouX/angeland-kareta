import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import { Users } from 'lucide-react'
import { AdminPagination } from '@/components/admin/data-table'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { customerHref, readCustomerFilters } from '@/lib/admin/customer-filters'
import { loadAdminCustomers } from '@/lib/admin/customers'
import type { SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'
import { CustomerControls } from './customer-controls'
import { CustomerDetail, CustomerDetailSkeleton } from './customer-detail'
import { CustomerTable } from './customer-table'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Customers') }
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requireWorkspace('customers.view')
  const params = await searchParams
  const filters = readCustomerFilters(params)
  const id = facilityId(params.customer)
  const { rows, count, page, pages } = await loadAdminCustomers(filters)
  const here = { ...filters, page }
  const filtered = filters.q || filters.status || filters.method
  return <>
    <ReservationPanel>
      <CustomerControls filters={here} count={count}>
        {rows.length ? <CustomerTable rows={rows} filters={here} /> :
          <ReservationEmpty Icon={Users} title={filtered ? 'No customers match these filters' : 'No registered customers yet'}
            description={filtered ? 'Try a different search or clear the filters.' : 'Customer profiles will appear here after registration.'} />}
        <AdminPagination page={page} pages={pages} label="Customer pages" href={next => customerHref({ ...here, page: next })} />
      </CustomerControls>
    </ReservationPanel>
    {id && <AdminDetailDialog key={String(id)} close={customerHref(here)} focusId="customer-results-title"
      title="Customer details" description="Personal information, account access, and recent reservations.">
      <Suspense fallback={<CustomerDetailSkeleton />}><CustomerDetail id={id} canManage={actor.administrator} canViewReservations={canUse(actor, 'reservations.view')} /></Suspense>
    </AdminDetailDialog>}
  </>
}
