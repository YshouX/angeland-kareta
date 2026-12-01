import Link from 'next/link'
import { ReceiptText, Wallet } from 'lucide-react'
import { adminSectionTab } from '@/components/admin/reservation-navigation'
import { adminPaymentHref, defaultAdminPaymentFilters, type PaymentTab } from '@/lib/admin/payment-filters'

export function PaymentNavigation({ tab, pending }: { tab?: PaymentTab; pending?: number }) {
  return <nav className="grid grid-cols-2 gap-1 border-b border-line sm:flex sm:gap-2" aria-label="Payment sections">
    <Link href={adminPaymentHref(defaultAdminPaymentFilters)} aria-current={tab === 'transactions' ? 'page' : undefined} className={adminSectionTab}>
      <ReceiptText size={17} className="shrink-0" aria-hidden />Transactions
      {!!pending && <span className="rounded-full bg-sage px-2 py-0.5 text-xs text-forest" aria-label={`${pending} pending ${pending === 1 ? 'review' : 'reviews'}`}>{pending}</span>}
    </Link>
    <Link href={adminPaymentHref({ ...defaultAdminPaymentFilters, tab: 'balances' })} aria-current={tab === 'balances' ? 'page' : undefined} className={adminSectionTab}>
      <Wallet size={17} className="shrink-0" aria-hidden />Outstanding Balances
    </Link>
  </nav>
}
