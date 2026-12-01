import { Suspense } from 'react'
import { loadCustomerDashboard } from '@/lib/customer/dashboard'
import { requireCustomer } from '@/lib/customer/identity'
import { Dashboard, DashboardSkeleton } from '@/components/customer/dashboard'

async function LiveDashboard() {
  const data = await loadCustomerDashboard().catch(error => {
    console.error('Customer dashboard query failed', error instanceof Error ? error.name : '')
    return null
  })
  if (!data) return <section className="customer-panel customer-empty" role="alert"><h2>Dashboard unavailable</h2><p>Refresh the page to try again.</p></section>
  return <Dashboard data={data} />
}

export default async function CustomerHome() {
  await requireCustomer()
  return <div className="customer-dashboard-region">
    <Suspense fallback={<DashboardSkeleton />}><LiveDashboard /></Suspense>
  </div>
}
