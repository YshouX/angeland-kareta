import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import { LiveRefresh } from '@/components/shared/live-refresh'
import { requireAdministrator } from '@/lib/admin/auth'
import { loadAnalytics } from '@/lib/admin/analytics'
import { analyticsHref, readAnalyticsQuery, type AnalyticsQuery } from '@/lib/admin/analytics-filters'
import { buildAnalyticsReport } from '@/lib/admin/analytics-report'
import { rangeLabel, type SearchParams } from '@/lib/admin/report-filters'
import { dateTimeText } from '@/lib/customer/reservation-options'
import { AnalyticsControls } from './analytics-controls'
import { AnalyticsSkeleton } from './analytics-skeleton'
import { OverviewCharts, TouristCharts } from './analytics-views'
import { ReportPreview } from './report-preview'
import './analytics.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Analytics & Reports') }
}

async function AnalyticsContent({ query }: { query: AnalyticsQuery }) {
  const data = await loadAnalytics(query)
  if (query.tab === 'reports') return <ReportPreview report={buildAnalyticsReport(query, data)} />
  return <div className="grid min-w-0 gap-3">
    {data.kind === 'overview' && <OverviewCharts data={data} />}
    {data.kind === 'tourists' && <TouristCharts data={data} />}
    <p className="text-xs text-muted">Last updated <time dateTime={data.updatedAt.toISOString()}>{dateTimeText(data.updatedAt)} PHT</time></p>
  </div>
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdministrator()
  const query = readAnalyticsQuery(await searchParams)
  const periodLabel = rangeLabel({ preset: 'custom', start: query.start, end: query.end })
  return <div className="grid w-full min-w-0 gap-4 sm:gap-5">
    <LiveRefresh url="/api/admin/analytics/events" event="analytics-updated" catchUp />
    <AnalyticsControls query={query} periodLabel={periodLabel}>
      <Suspense key={analyticsHref(query)} fallback={<AnalyticsSkeleton tab={query.tab} />}>
        <AnalyticsContent query={query} />
      </Suspense>
    </AnalyticsControls>
  </div>
}
