import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { ReceiptText, Wallet } from 'lucide-react'
import { manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'
import { requireCustomer } from '@/lib/customer/identity'
import { checkoutConfig } from '@/lib/customer/paymongo'
import { walletSettings } from '@/lib/customer/payment-proof'
import { emptyPaymentFilters, paymentHref, readPaymentFilters } from '@/lib/customer/payment-options'
import { loadCustomerFunds, loadPayment, loadTransactions } from '@/lib/customer/payments'
import { PaymentFiltersBar } from '@/components/customer/payment-filters'
import { OutstandingBalances, PaymentSummary, PaymentTransactions, PayBalancePanel, TransactionPanel } from '@/components/customer/payment-history'
import { PaymentPanel } from '@/components/customer/payment-panel'
import '../reservations/reservations.css'
import './payments.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Payment History') }
}

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, identity] = await Promise.all([searchParams, requireCustomer()])
  const filters = readPaymentFilters(params)
  const customerId = BigInt(identity.customerId)
  const paymentId = facilityId(params.payment)
  const payId = facilityId(params.pay)
  const [funds, transactions, payment] = await Promise.all([
    loadCustomerFunds(customerId), filters.tab === 'transactions' ? loadTransactions(customerId, filters) : null,
    paymentId ? loadPayment(customerId, paymentId) : null,
  ])
  const today = manilaDate()
  const wallet = walletSettings()
  const checkoutReference = checkoutConfig()?.reference
  const payBooking = payId ? funds.balances.find(booking => booking.id === payId) : undefined
  return <div className="reservation-module payment-module">
    <PaymentSummary funds={funds} />
    <nav className="reservation-tabs payment-tabs" aria-label="Payment views" id="payment-list-start" tabIndex={-1}>
      <Link href={paymentHref(filters.tab === 'transactions' ? filters : emptyPaymentFilters)} aria-current={filters.tab === 'transactions' ? 'page' : undefined}>
        <ReceiptText size={17} aria-hidden="true" /><span>Payments</span>
      </Link>
      <Link href={paymentHref({ ...emptyPaymentFilters, tab: 'balances' })} aria-current={filters.tab === 'balances' ? 'page' : undefined}>
        <Wallet size={17} aria-hidden="true" /><span>Remaining balances</span>
      </Link>
    </nav>
    {transactions ? <>
      <PaymentFiltersBar filters={filters} today={today} reservation={filters.reservation ? transactions.rows[0]?.reservationReference : undefined} />
      <PaymentTransactions filters={filters} transactions={transactions} />
    </> : <OutstandingBalances funds={funds} filters={filters} checkoutReference={checkoutReference} walletEnabled={!!wallet} />}
    {payment ? <TransactionPanel key={String(payment.payment.id)} data={payment} filters={filters} submitted={params.submitted === '1'}
      checkoutEnabled={checkoutReference === payment.booking.referenceCode}
      walletEnabled={!!wallet} /> :
      params.payment !== undefined ? <PaymentPanel centered title="Payment unavailable" back={paymentHref(filters)}>
        <p className="payment-notice">This payment could not be found in your account.</p>
      </PaymentPanel> :
        payId && <PayBalancePanel row={payBooking} filters={filters} wallet={wallet}
          checkoutEnabled={!!payBooking && checkoutReference === payBooking.referenceCode} today={today} />}
  </div>
}
