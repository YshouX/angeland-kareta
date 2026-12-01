import { reportCell, type AnalyticsReport } from '@/lib/admin/analytics-report'
import { ReportActions } from './report-actions'

export function ReportPreview({ report }: { report: AnalyticsReport }) {
  return <article className="analytics-print admin-card grid min-w-0 gap-5 p-4 sm:p-6" aria-label="Report preview">
    <header className="flex min-w-0 flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
      <div className="min-w-0">
        <h2 className="text-xl font-bold text-forest sm:text-2xl">{report.title}</h2>
        <p className="mt-1 text-sm text-muted">{report.period} · {report.basis}</p>
        <p className="mt-1 text-sm text-muted">{report.filters}</p>
        <p className="mt-2 text-xs text-muted">Generated {report.updated}</p>
      </div>
      <ReportActions report={report} />
    </header>
    {report.note && <p className="text-sm text-muted">{report.note}</p>}
    {report.tables.map((table, index) => <section key={table.title} className="min-w-0" aria-labelledby={`report-table-${index}`}>
      <h3 id={`report-table-${index}`} className="mb-2 font-bold text-forest">{table.title}</h3>
      {table.rows.length > 0 ? <div className="analytics-report-scroll overflow-x-auto rounded-field border border-line"
        tabIndex={0} role="group" aria-label={table.title + ' table'}>
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-sage/55"><tr>{table.columns.map(column => <th key={column.label} scope="col"
            className="px-3 py-2.5 font-semibold text-forest">{column.label}</th>)}</tr></thead>
          <tbody>{table.rows.map((row, i) => <tr key={i} className="border-t border-line">
            {row.map((value, j) => j === 0 ?
              <th key={j} scope="row" className="px-3 py-2 font-medium wrap-anywhere">{reportCell(value, table.columns[j], row)}</th> :
              <td key={j} className="px-3 py-2 wrap-anywhere">{reportCell(value, table.columns[j], row)}</td>)}
          </tr>)}</tbody>
        </table>
      </div> : <p className="rounded-field border border-line bg-explore/45 px-3 py-4 text-sm text-muted">No matching records in this section.</p>}
    </section>)}
  </article>
}
