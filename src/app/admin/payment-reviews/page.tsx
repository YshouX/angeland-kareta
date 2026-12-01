import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import { ReceiptText, Wallet } from 'lucide-react'
import { Prisma } from '@/generated/prisma/client'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'
import { LiveRefresh } from '@/components/shared/live-refresh'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { AdminPagination } from '@/components/admin/data-table'
import { AdminRowAction } from '@/components/admin/row-action'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { adminPaymentHref, readAdminPaymentFilters, type AdminPaymentFilters } from '@/lib/admin/payment-filters'
import { countPendingPaymentReviews, loadAdminBalances, loadAdminTransactions } from '@/lib/admin/payments'
import type { SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'
import { methodLabel, paymentReference, paymentTypes, transactionStatus } from '@/lib/customer/payment-options'
import { paymentPlan } from '@/lib/customer/payments'
import { dateText } from '@/lib/customer/reservation-options'
import { recordedMoney } from '@/lib/customer/reservation-payment'
import { PaymentControls } from './payment-controls'
import { BalanceDetail, PaymentDetailSkeleton, TransactionBadge, TransactionDetail, balanceLabel } from './payment-detail'
import { PaymentNavigation } from './payment-navigation'
import { PaymentTable } from './payment-table'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Payments') }
}

function OpenDetails({ href, label, reference }: { href: string; label: 'Review' | 'Record Payment' | 'View Details'; reference: string }) {
  const action = label === 'Review' ? 'review' : label === 'Record Payment' ? 'payment' : 'details'
  return <AdminRowAction href={href} label={`${label} for ${reference}`} action={action} scroll={false} prefetch={false} />
}

function Pages({ filters, page, pages }: { filters: AdminPaymentFilters; page: number; pages: number }) {
  return <AdminPagination page={page} pages={pages} label="Payment pages" href={next => adminPaymentHref({ ...filters, page: next })} />
}

async function TransactionResults({ filters, canReview, canCash }: { filters: AdminPaymentFilters; canReview: boolean; canCash: boolean }) {
  const { rows, count, page, pages } = await loadAdminTransactions(filters)
  const filtered = filters.q || filters.status || filters.method || filters.from || filters.to
  return <PaymentControls filters={{ ...filters, page }} count={count}>
    {rows.length ? <PaymentTable tab="transactions" rows={rows.map(row => {
      const reference = paymentReference(row)
      return { id: row.id, cells: [
        reference, row.reservationReference, row.customerName, dateText(row.paymentDate),
        methodLabel(row), paymentTypes[row.paymentType] ?? row.paymentType,
        recordedMoney(new Prisma.Decimal(row.amount), row.currency),
        <TransactionBadge key="status" record={row} />,
        <OpenDetails key="details" href={adminPaymentHref({ ...filters, page }, { payment: row.id })} reference={reference}
          label={transactionStatus(row) === 'review' && (row.paymentMethod === 'cash' ? canCash : canReview) ? 'Review' : 'View Details'} />,
      ] }
    })} /> : <ReservationEmpty Icon={ReceiptText} title={filtered ? 'No transactions match these filters' : 'No payment transactions yet'}
      description={filtered ? 'Try a different reference or clear the filters.' : 'Payment submissions and cash collections will appear here.'} />}
    <Pages filters={filters} page={page} pages={pages} />
  </PaymentControls>
}

async function BalanceResults({ filters, canCash }: { filters: AdminPaymentFilters; canCash: boolean }) {
  const { rows, count, unpriced, page, pages } = await loadAdminBalances(filters)
  return <PaymentControls filters={{ ...filters, page }} count={count}>
    {unpriced > 0 && <p className="px-4 pt-3 text-sm text-muted sm:px-6">
      {unpriced} {unpriced === 1 ? 'reservation has an unavailable balance' : 'reservations have unavailable balances'}. Review the recorded charges before collecting payment.
    </p>}
    {rows.length ? <PaymentTable tab="balances" rows={rows.map(({ booking, money }) => ({
      id: String(booking.id), cells: [
        booking.referenceCode, `${booking.customer.firstName} ${booking.customer.lastName}`,
        [...new Set(booking.items.map(item => item.facility.name))].join(', ') || 'Unrecorded',
        dateText(booking.bookedStartAt), balanceLabel(money.total), balanceLabel(money.paid),
        <strong key="balance" className="text-forest">{balanceLabel(money.balance)}</strong>,
        <span key="status" className="admin-status-badge" data-status="pending">{money.status}</span>,
        <OpenDetails key="details" href={adminPaymentHref({ ...filters, page }, { reservation: String(booking.id) })}
          reference={booking.referenceCode} label={canCash && !money.pending && paymentPlan(booking) ? 'Record Payment' : 'View Details'} />,
      ],
    }))} /> : <ReservationEmpty Icon={Wallet} title={filters.q ? 'No outstanding balances match your search' : 'No recorded outstanding balances'}
      description={filters.q ? 'Try a different reservation, customer, or facility.' : 'Unpaid and partially paid reservations will appear here.'} />}
    <Pages filters={filters} page={page} pages={pages} />
  </PaymentControls>
}

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requireWorkspace('payments.view')
  const canCash = canUse(actor, 'payments.cash')
  const canReview = canUse(actor, 'payments.review')
  const params = await searchParams
  const filters = readAdminPaymentFilters(params)
  const payment = facilityId(params.payment)
  const reservation = facilityId(params.reservation)
  const pending = await countPendingPaymentReviews()
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6">
    <LiveRefresh url="/api/admin/payment-reviews/events" event="booking-updated" reservations />
    <PaymentNavigation tab={filters.tab} pending={pending} />
    <ReservationPanel>
      {filters.tab === 'balances' ? <BalanceResults filters={filters} canCash={canCash} /> : <TransactionResults filters={filters} canCash={canCash} canReview={canReview} />}
    </ReservationPanel>
    {(payment || reservation) && <AdminDetailDialog key={payment ? 'payment-' + payment : 'balance-' + reservation} close={adminPaymentHref(filters)} focusId="payment-results-title"
      title={payment ? 'Payment Details' : 'Reservation Balance'}
      focusTitleOnOpen
      icon={<span className="grid size-10 shrink-0 place-items-center rounded-field bg-[var(--status-green-bg)] text-forest"><Wallet size={21} aria-hidden /></span>}
      className="flex flex-col gap-0 overflow-hidden border-line bg-ivory p-0 [&>[data-slot=dialog-close]]:end-3 [&>[data-slot=dialog-close]]:top-3"
      headerClassName="shrink-0 items-center py-4 ps-4 pe-14 sm:ps-6 [&_[data-slot=dialog-description]]:sr-only"
      description={payment ? 'Review the payment and its reservation balance.' : 'Review verified payments and collect cash where eligible.'}>
      <div role="region" aria-label="Payment information" tabIndex={0}
        className="grid min-h-0 min-w-0 content-start gap-4 overflow-y-auto overscroll-contain px-4 pb-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest sm:gap-5 sm:px-6 sm:pb-6">
        <Suspense fallback={<PaymentDetailSkeleton transaction={!!payment} />}>
          {payment ? <TransactionDetail id={payment} canReview={canReview} canCash={canCash} /> :
            reservation && <BalanceDetail id={reservation} filters={filters} canCash={canCash} />}
        </Suspense>
      </div>
    </AdminDetailDialog>}
  </div>
}
