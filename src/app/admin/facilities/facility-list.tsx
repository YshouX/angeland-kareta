'use client'

import Link from 'next/link'
import { ArrowRight, Moon, Plus, Search, Sun, Users } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { categories, facilityCategoryLabels, operationalStatuses } from '@/lib/admin/facility-fields'
import { facilityCapacityLabel } from '@/lib/customer/facility-options'
import { AdminLayoutToggle, useAdminLayoutView } from '@/components/admin/layout-toggle'
import { AdminRowAction } from '@/components/admin/row-action'
import { formatFacilityRate, type AdminFacilityRow } from './presentation'

const viewPreference = 'reserba-admin-facility-view'
const visitColumns = [
  { unit: 'day_tour', label: 'Day Tour', Icon: Sun },
  { unit: 'overnight', label: 'Overnight', Icon: Moon },
] as const

function visitRates(facility: AdminFacilityRow) {
  return visitColumns.map(({ unit, label, Icon }) => ({ label, Icon, rate: facility.rates.find(rate => rate.unit === unit) }))
}

function FacilityStatus({ status }: { status: AdminFacilityRow['status'] }) {
  return <span className="admin-status-badge"
    data-status={status === 'active' ? 'confirmed' : status === 'maintenance' ? 'pending' : undefined}>
    {operationalStatuses[status as keyof typeof operationalStatuses] ?? status}
  </span>
}

function FacilityDetailsLink({ facility }: { facility: AdminFacilityRow }) {
  return <Button asChild variant="outline" size="sm" className="admin-facility-card-action min-h-11">
    <Link href={`/admin/facilities/${facility.id}`} aria-label={`View Details for ${facility.name}`}>
      View Details<ArrowRight size={16} aria-hidden />
    </Link>
  </Button>
}

function FacilityTable({ facilities }: { facilities: AdminFacilityRow[] }) {
  return <div className="admin-card admin-table-scroll">
    <table>
      <caption className="sr-only">Managed facilities</caption>
      <thead><tr>{['Facility', 'Category', 'Capacity', ...visitColumns.map(column => column.label), 'Status', 'Action'].map(label =>
        <th key={label} scope="col" data-field={label === 'Action' ? 'action' : undefined}>{label}</th>)}</tr></thead>
      <tbody>{facilities.map(facility => <tr key={facility.id}>
        <th scope="row"><div className="flex items-center gap-2">
          <FacilityPhoto photo={facility.photo} fit="cover" className="relative grid h-12 w-16 shrink-0 place-content-center justify-items-center overflow-hidden rounded-field bg-sage text-[0px] [&_svg]:size-5" sizes="64px" />
          <span>{facility.name}</span>
        </div></th>
        <td data-label="Category">{facilityCategoryLabels[facility.category]}</td>
        <td data-label="Capacity">{facilityCapacityLabel(facility.minimumCapacity, facility.capacity, 'Unavailable')}</td>
        {visitRates(facility).map(({ label, rate }) => <td key={label} data-label={label}>{formatFacilityRate(rate)}</td>)}
        <td data-label="Status"><FacilityStatus status={facility.status} /></td>
        <td data-field="action"><AdminRowAction href={`/admin/facilities/${facility.id}`} label={`View Details for ${facility.name}`} /></td>
      </tr>)}</tbody>
    </table>
  </div>
}

function FacilityGrid({ facilities }: { facilities: AdminFacilityRow[] }) {
  return <div className="admin-facility-grid">
    {facilities.map(facility => {
      const rates = visitRates(facility).filter(({ rate }) => rate)
      const photo = facility.photo
      return <article key={facility.id} className="admin-facility-card shadow-sm">
        <div className="admin-facility-card-cover">
          <FacilityPhoto photo={photo ? { ...photo, alt: photo.alt || facility.name } : null}
            className="admin-facility-card-photo" fit="cover" hideLabel
            sizes="auto, (min-width: 96rem) 25vw, (min-width: 80rem) 33vw, (min-width: 48rem) 50vw, 100vw" />
          <div className="admin-facility-card-status"><FacilityStatus status={facility.status} /></div>
          <span className="admin-facility-card-capacity">
            <Users size={16} aria-hidden />
            <span className="sr-only">Capacity </span>
            {facilityCapacityLabel(facility.minimumCapacity, facility.capacity, 'Unavailable')}
          </span>
        </div>
        <div className="admin-facility-card-body">
          <div>
            <h2 className="admin-facility-card-title">{facility.name}</h2>
            <p className="mt-1 text-sm text-muted">{facilityCategoryLabels[facility.category]}</p>
          </div>
          {rates.length > 0 && <dl className="admin-facility-card-rates">
            {rates.map(({ label, Icon, rate }) => <div key={label} className="admin-facility-card-rate">
              <dt><Icon size={17} aria-hidden />{label}</dt>
              <dd>{formatFacilityRate(rate).replace(/\.00$/, '')}</dd>
            </div>)}
          </dl>}
          <FacilityDetailsLink facility={facility} />
        </div>
      </article>
    })}
  </div>
}

export function FacilityList({ facilities, canEdit }: { facilities: AdminFacilityRow[]; canEdit: boolean }) {
  const params = useSearchParams()
  const [view, chooseView] = useAdminLayoutView(viewPreference)
  const category = params.get('category') ?? ''
  const status = params.get('status') ?? ''
  const search = params.get('q')?.slice(0, 100) ?? ''
  const matches = facilities.filter(facility => (!category || facility.category === category) &&
    (!status || facility.status === status) && facility.name.toLowerCase().includes(search.trim().toLowerCase()))
  const categoryOptions = ['', ...categories, ...(facilities.some(f => f.category === 'other') ? ['other' as const] : [])] as const

  function update(key: string, value: string) {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    window.history.replaceState(null, '', url.pathname + url.search)
  }

  return <section className="admin-facility-index grid min-w-0 gap-4" aria-labelledby="admin-page-title">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="grid w-full max-w-sm gap-1 text-sm font-semibold">Search facilities
        <span className="relative">
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input type="search" value={search} maxLength={100} placeholder="Facility name"
            onChange={event => update('q', event.target.value)} className="min-h-11 pl-10" />
        </span>
      </label>
      {canEdit && <Button asChild className="gap-2"><Link href="/admin/facilities/new"><Plus size={17} aria-hidden="true" /> Add Facility</Link></Button>}
    </div>
    <div role="group" aria-label="Facility filters" className="admin-card admin-facility-filters">
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-semibold">Category</legend>
        <div className="flex flex-wrap gap-1.5">
          {categoryOptions.map(value => <button key={value} type="button" aria-pressed={category === value}
            onClick={() => update('category', value)} className="admin-button min-h-11!">
            {value ? facilityCategoryLabels[value] : 'All categories'}
          </button>)}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm font-semibold">Operational status</legend>
        <div className="flex flex-wrap gap-1.5">
          {[['', 'All statuses'], ...Object.entries(operationalStatuses)].map(([value, label]) =>
            <button key={value} type="button" aria-pressed={status === value} className="admin-button min-h-11!"
              onClick={() => update('status', value)}>{label}</button>)}
        </div>
      </fieldset>
      <AdminLayoutToggle label="Facility layout" view={view} onChange={chooseView} />
    </div>
    <p className="admin-secondary" role="status">{matches.length} {matches.length === 1 ? 'facility' : 'facilities'}</p>
    {!matches.length ? <p className="admin-card p-4">No facilities match the current filters.</p> :
      <div key={view} className="admin-facility-results">
        {view === 'grid' ? <FacilityGrid facilities={matches} /> : <FacilityTable facilities={matches} />}
      </div>}
  </section>
}
