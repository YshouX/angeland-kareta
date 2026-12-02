import { reportCell, type AnalyticsReport } from '@/lib/admin/analytics-report'
import { ReportActions } from './report-actions'

export function ReportPreview({ report }: { report: AnalyticsReport }) {
  const scope = [
    ['Reporting period', report.period + ' · Philippine time'],
    ['Applied filters', report.filters],
    ['Date basis', report.basis],
  ]

  return <article className="analytics-print admin-card grid min-w-0 gap-5 p-4 sm:p-6" aria-label="Report preview">
    <header className="grid min-w-0 gap-3 border-b border-line pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-forest sm:text-2xl">{report.title}</h2>
          <p className="mt-1 text-xs text-muted">Generated {report.updated}</p>
        </div>
        <ReportActions report={report} />
      </div>
      <dl className="grid min-w-0 gap-x-5 gap-y-2 rounded-field bg-sage/35 px-3 py-2.5 text-sm md:grid-cols-2 xl:grid-cols-3">
        {scope.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs font-semibold text-forest">{label}</dt>
          <dd className="mt-0.5 wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
    </header>
    {report.emptyMessage && <p className="rounded-field border border-line bg-explore/45 px-3 py-4 text-sm" role="status">{report.emptyMessage}</p>}
    {report.tables.map((table, index) => {
      const wide = table.columns.length >= 4
      return <section key={table.title} className="min-w-0" aria-labelledby={`report-table-${index}`}>
        <h3 id={`report-table-${index}`} className="mb-2 font-bold text-forest">{table.title}</h3>
        {table.rows.length > 0 ? <>
          {wide && <p className="analytics-no-print mb-1.5 text-xs text-muted md:hidden">Scroll to see all columns.</p>}
          <div className="analytics-report-scroll overflow-x-auto rounded-field border border-line"
            tabIndex={wide ? 0 : undefined} role="group" aria-label={table.title + ' table'}>
            <table data-wide={wide || undefined} className="analytics-report-table w-full border-collapse text-left text-sm">
              <thead className="bg-sage/55"><tr>{table.columns.map(column => <th key={column.label} scope="col"
                className={`px-3 py-2 font-semibold text-forest ${column.kind ? 'text-right' : ''}`}>{column.label}</th>)}</tr></thead>
              <tbody>{table.rows.map((row, i) => <tr key={i} className="border-t border-line">
                {row.map((value, j) => j === 0 ?
                  <th key={j} scope="row" className="px-3 py-2 text-left font-medium wrap-anywhere">{reportCell(value, table.columns[j], row)}</th> :
                  <td key={j} className={`px-3 py-2 wrap-anywhere ${table.columns[j].kind ? 'text-right tabular-nums' : ''}`}>{reportCell(value, table.columns[j], row)}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </> : <p className="rounded-field border border-line bg-explore/45 px-3 py-4 text-sm text-muted">No matching records in this section.</p>}
      </section>
    })}
    {report.note && <p className="border-t border-line pt-3 text-sm text-muted">{report.note}</p>}
  </article>
}
