import { Suspense } from 'react'
import { DashboardReportContent } from '@/components/admin/dashboard-report'
import { ReportToolbar } from '@/components/admin/report-toolbar'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { loadDashboardReport } from '@/lib/admin/report'
import { loadReportFacilities } from '@/lib/admin/report-facilities'
import { manilaDate, rangeLabel, readReportParams, reportHref, type Filters, type ReportFacility, type ReportRange, type SearchParams } from '@/lib/admin/report-filters'

async function ReportingData(props: { filters: Filters; range: ReportRange; today: string; facilities: ReportFacility[]; overviewOnly: boolean }) {
  let report
  try {
    report = await loadDashboardReport(props.filters, props.range, props.today, props.facilities)
  } catch (error) {
    console.error('Admin reporting failed', error)
    return <DashboardReportContent {...props} state="error" />
  }
  return <DashboardReportContent {...props} report={report} />
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requireWorkspace('dashboard.view')
  const today = manilaDate()
  const params = await searchParams
  let facilities: ReportFacility[] = []
  let catalogUnavailable = false
  try {
    facilities = await loadReportFacilities()
  } catch (error) {
    console.error('Admin facility catalog failed', error)
    catalogUnavailable = true
  }
  const { filters, range } = readReportParams(params, today, facilities)
  const props = { filters, range, today, facilities, overviewOnly: !actor.administrator }
  return <>
    <ReportToolbar filters={filters} range={range} periodLabel={rangeLabel(range)} facilities={facilities} showWalkIn={canUse(actor, 'reservations.create')} />
    {catalogUnavailable ? <DashboardReportContent {...props} state="error" /> : <Suspense key={reportHref(filters, range.preset, range.start, range.end)} fallback={<DashboardReportContent {...props} state="loading" />}>
      <ReportingData {...props} />
    </Suspense>}
  </>
}
