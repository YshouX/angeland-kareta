'use client'

import { Download, Printer } from 'lucide-react'
import { analyticsCsv, type AnalyticsReport } from '@/lib/admin/analytics-report'

export function ReportActions({ report }: { report: AnalyticsReport }) {
  function download() {
    const url = URL.createObjectURL(new Blob([analyticsCsv(report)], { type: 'text/csv;charset=utf-8' }))
    const element = document.createElement('a')
    element.href = url
    element.download = report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv'
    element.click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }
  return <div className="analytics-no-print flex flex-wrap gap-2">
    <button type="button" onClick={download} className="admin-button admin-primary min-h-11!"><Download size={16} aria-hidden />Download CSV</button>
    <button type="button" onClick={() => window.print()} className="admin-button min-h-11!"><Printer size={16} aria-hidden />Print / Save PDF</button>
  </div>
}
