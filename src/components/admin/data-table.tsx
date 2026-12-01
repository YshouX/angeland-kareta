import type { ReactNode } from 'react'
import Link from 'next/link'
import { Skeleton } from '@/components/ui/skeleton'

export function AdminDataTable({ labels, caption, rows, skeleton, actionLabel = 'Action' }: {
  labels: readonly string[]; caption: string; rows: { id: string; cells: ReactNode[] }[]; skeleton?: string; actionLabel?: string
}) {
  return <div className="admin-table-scroll min-w-0 pt-2" aria-hidden={skeleton ? true : undefined} data-table-skeleton={skeleton}>
    <table>
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{labels.map(label => <th key={label} scope="col" data-field={label === actionLabel ? 'action' : undefined}>
        {skeleton ? <Skeleton className="h-3 w-4/5" /> : label}
      </th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => <tr key={id}>
        <th scope="row">{cells[0]}</th>
        {cells.slice(1).map((cell, index) => {
          const label = labels[index + 1]
          return <td key={label} data-label={skeleton ? undefined : label}
            data-field={label === actionLabel ? 'action' : label === 'Facility' ? 'facility' : undefined}>{cell}</td>
        })}
      </tr>)}</tbody>
    </table>
  </div>
}

export function AdminPagination({ page, pages, label, href }: {
  page: number; pages: number; label: string; href: (page: number) => string
}) {
  if (pages <= 1) return null
  return <nav className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 sm:px-6" aria-label={label}>
    {page > 1 && <Link className="admin-button min-h-11!" href={href(page - 1)} scroll={false}>Previous</Link>}
    <span className="text-sm text-muted">Page {page} of {pages}</span>
    {page < pages && <Link className="admin-button min-h-11!" href={href(page + 1)} scroll={false}>Next</Link>}
  </nav>
}
