import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { AdminDataTable } from '@/components/admin/data-table'
import type { PaymentTab } from '@/lib/admin/payment-filters'

const columns = {
  transactions: ['Payment reference', 'Reservation reference', 'Customer', 'Payment date', 'Method', 'Type', 'Amount', 'Verification status', 'Action'],
  balances: ['Reservation reference', 'Customer', 'Facility', 'Visit date', 'Total charges', 'Verified payments', 'Outstanding balance', 'Payment status', 'Action'],
}

export function PaymentTable({ tab, rows, loading = false }: {
  tab: PaymentTab; rows: { id: string; cells: ReactNode[] }[]; loading?: boolean
}) {
  return <AdminDataTable labels={columns[tab]} rows={rows}
    caption={tab === 'transactions' ? 'Payment transactions' : 'Outstanding reservation balances'} skeleton={loading ? tab : undefined} />
}

export function PaymentResultsSkeleton({ tab }: { tab: PaymentTab }) {
  return <PaymentTable tab={tab} loading rows={[0, 1, 2].map(row => ({
    id: String(row),
    cells: columns[tab].map((label, index) => <Skeleton key={label}
      className={label === 'Action' ? 'admin-row-action-skeleton' : index === 7 ? 'h-5 w-20 max-w-full rounded-full' : 'h-3.5 w-4/5'} />),
  }))} />
}
