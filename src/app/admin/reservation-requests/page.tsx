import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import Link from 'next/link'
import { CalendarClock, CalendarPlus, CalendarX, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdminRowAction } from '@/components/admin/row-action'
import { ReservationEmpty } from '@/components/admin/reservation-workspace'
import { LiveReservationWorkspace } from '@/components/admin/live-reservation-workspace'
import { RequestDetailSkeleton, ReservationLoading } from '@/components/admin/reservation-skeleton'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { loadRequestQueue } from '@/lib/admin/request-queue'
import { dateTimeText, requestLabels, requestStatusLabel } from '@/lib/customer/reservation-options'
import { proposalText, RequestDetail } from './request-detail'
import { readRequestFilters, requestReference, requestUrl } from './request-filters'
import { RequestFilterControls } from './request-filter-controls'
import { RequestReviewDialog } from './review-dialog'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Reservation Requests') }
}
const typeIcon = { change: CalendarClock, extension: CalendarPlus, cancellation: CalendarX }

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default function ReservationReviewPage({ searchParams }: Props) {
  return <LiveReservationWorkspace current="/admin/reservation-requests">
    <Suspense fallback={<ReservationLoading view="requests" />}>
      <Requests searchParams={searchParams} />
    </Suspense>
  </LiveReservationWorkspace>
}

async function Requests({ searchParams }: Props) {
  const actor = await requireWorkspace('reservations.view')
  const query = await searchParams
  const filters = readRequestFilters(query)
  const selected = requestReference(query.review)
  const data = await loadRequestQueue(filters)
  const here = { ...filters, page: data.page }
  return <>
    <RequestFilterControls filters={here} count={data.count}>
      {data.rows.length ? <div className="admin-table-scroll pt-2">
        <table>
          <caption className="sr-only">Customer reservation requests</caption>
          <thead><tr>{['Request', 'Reservation', 'Customer', 'Type', 'Requested changes', 'Submitted', 'Status', 'Action'].map(label =>
            <th key={label} scope="col" data-field={label === 'Action' ? 'action' : undefined}>{label}</th>)}</tr></thead>
          <tbody>
            {data.rows.map(row => {
              const Icon = typeIcon[row.kind]
              const reference = `${row.kind}-${row.id}`
              const reviewable = row.status === 'pending' && canUse(actor, 'reservations.requests')
              return <tr key={reference}>
                <th scope="row">{reference}</th>
                <td data-label="Reservation">{row.reference}</td>
                <td data-label="Customer">{row.customer}</td>
                <td data-label="Type"><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Icon size={16} aria-hidden="true" className="shrink-0 text-forest" />{requestLabels[row.kind]}</span></td>
                <td data-label="Requested changes">{proposalText(row)}</td>
                <td data-label="Submitted">{dateTimeText(row.submitted)}</td>
                <td data-label="Status"><span className="admin-status-badge"
                  data-status={row.status === 'approved' ? 'confirmed' : row.status === 'rejected' ? 'no_show' : row.status}>
                  {requestStatusLabel(row.status)}
                </span></td>
                <td data-field="action">
                  <AdminRowAction href={requestUrl(here, { review: reference })} scroll={false} id={`review-${reference}`}
                    action={reviewable ? 'review' : 'details'} label={`${reviewable ? 'Review' : 'View details for'} ${reference}`} />
                </td>
              </tr>
            })}
          </tbody>
        </table>
      </div> : <div className="rounded-b-panel bg-explore/30">
        <ReservationEmpty Icon={Inbox} title={data.total ? 'No requests match these filters' : 'No requests submitted yet'}
          description={data.total ? 'Try a different search term or clear the filters to see more requests.'
            : 'Change, extension, and cancellation requests from customers will appear here for review.'} />
      </div>}
      {data.pages > 1 && <nav className="flex flex-wrap items-center gap-2 p-4 sm:p-6" aria-label="Requests pagination">
        {data.page > 1 && <Button asChild variant="outline"><Link href={requestUrl(here, { page: data.page - 1 })} scroll={false}>Previous</Link></Button>}
        <span className="px-2 text-sm">Page {data.page} of {data.pages}</span>
        {data.page < data.pages && <Button asChild variant="outline"><Link href={requestUrl(here, { page: data.page + 1 })} scroll={false}>Next</Link></Button>}
      </nav>}
    </RequestFilterControls>
    {selected && <RequestReviewDialog key={`${selected.type}-${selected.id}`} reference={`${selected.type}-${selected.id}`} close={requestUrl(here)}>
      <Suspense fallback={<RequestDetailSkeleton />}>
        <RequestDetail {...selected} canReview={canUse(actor, 'reservations.requests')} />
      </Suspense>
    </RequestReviewDialog>}
  </>
}
