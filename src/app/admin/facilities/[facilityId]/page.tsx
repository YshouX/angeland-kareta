import { randomUUID } from 'node:crypto'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  BedDouble, BriefcaseMedical, CheckCircle2, ChevronLeft, CookingPot, Fan, House, Info, Layers,
  ListCheck, Moon, Pencil, Shield, Snowflake, Sun, Trees, UsersRound, Waves,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { readAdminFacility } from '@/lib/admin/facility-management'
import { editableRates, facilityCategoryLabels, operationalStatuses } from '@/lib/admin/facility-fields'
import { facilityCapacityLabel, facilityId } from '@/lib/customer/facility-options'
import { FacilityForm } from '../facility-form'
import { FacilityPhotos } from '../facility-photos'
import { formatFacilityRate } from '../presentation'

const base = '/admin/facilities'
const card = 'admin-card min-w-0 p-4 sm:p-5'
const title = 'text-sm font-bold tracking-wide text-forest uppercase'
const amenities = [
  [/air[\s-]?condition/i, Snowflake], [/mattress|\bbed/i, BedDouble], [/pillow|blanket|linen/i, Layers],
  [/mosquito|\bnet\b/i, Shield], [/first aid/i, BriefcaseMedical], [/\bfans?\b/i, Fan],
  [/grill|kitchen|utensil/i, CookingPot], [/pool|swim/i, Waves], [/resort|park/i, Trees],
] as const

function AmenityList({ label, items, columns }: { label: string; items: string[]; columns?: boolean }) {
  return <div className="min-w-0">
    <h3 className={title}>{label}</h3>
    <ul className={`mt-3 grid gap-x-4 gap-y-2.5 ${columns ? '@min-[30rem]:grid-cols-2' : ''}`}>
      {items.map(item => {
        const Icon = amenities.find(([pattern]) => pattern.test(item))?.[1] ?? ListCheck
        return <li key={item} className="flex min-w-0 items-start gap-2.5 text-sm">
          <Icon size={19} className="mt-0.5 shrink-0 text-forest" aria-hidden="true" /><span className="wrap-anywhere">{item}</span>
        </li>
      })}
    </ul>
  </div>
}

export default async function FacilityDetailsPage({ params, searchParams }: {
  params: Promise<{ facilityId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const actor = await requireWorkspace('facilities.view')
  const [{ facilityId: reference }, query] = await Promise.all([params, searchParams])
  const adding = reference === 'new'
  const editing = adding || query.edit === '1'
  if (editing) await requireWorkspace('facilities.edit')
  const id = facilityId(reference)
  const facility = id ? await readAdminFacility(id) : null
  if (!adding && !facility) notFound()
  const here = base + '/' + reference

  return <section className="@container grid w-full min-w-0 gap-4 sm:gap-5" aria-labelledby="facility-title">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <Button asChild variant="ghost" className="-ml-2 gap-1 px-2"><Link href={base}><ChevronLeft size={17} aria-hidden="true" /> Facilities list</Link></Button>
        <h2 id="facility-title" className="mt-1 text-2xl leading-tight font-bold wrap-anywhere text-forest sm:text-3xl">{adding ? 'Add Facility' : facility?.name}</h2>
        {!editing && facility && <p className="mt-1 text-sm text-muted">{facilityCategoryLabels[facility.category]}</p>}
      </div>
      {!editing && canUse(actor, 'facilities.edit') && <Button asChild className="gap-2"><Link href={here + '?edit=1'}><Pencil size={16} aria-hidden="true" /> Edit Details</Link></Button>}
    </header>
    {query.saved === '1' && !editing && <p role="status" className="text-sm font-semibold text-forest">Facility saved.</p>}
    {editing ? <FacilityForm key={facility?.revision ?? 'new'} facility={facility ?? undefined}
      revision={facility?.revision ?? randomUUID()} cancel={adding ? base : here} /> : facility && <>
      <div className="grid items-start gap-4 @min-[49rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] sm:gap-5">
        <section className={card}>
          <h3 className={title}>Facility details</h3>
          <dl className="mt-4 grid gap-3 @min-[34rem]:grid-cols-3">
            {[
              { label: 'Category', Icon: House, value: facilityCategoryLabels[facility.category] },
              { label: 'Guest capacity', Icon: UsersRound, value: facilityCapacityLabel(facility.minimumCapacity, facility.capacity) },
              { label: 'Status', Icon: CheckCircle2, value: <span className="admin-status-badge"
                data-status={facility.status === 'active' ? 'confirmed' : facility.status === 'maintenance' ? 'pending' : undefined}>
                {operationalStatuses[facility.status as keyof typeof operationalStatuses] ?? facility.status}
              </span> },
            ].map(({ label, Icon, value }) => <div key={label} className="relative min-h-9 min-w-0 pl-11">
              <dt className="text-xs text-muted"><span className="absolute top-0 left-0 grid size-9 place-items-center rounded-field bg-sage text-forest">
                <Icon size={19} aria-hidden="true" />
              </span>{label}</dt>
              <dd className="mt-0.5 text-sm font-bold wrap-anywhere">{value}</dd>
            </div>)}
          </dl>
          {facility.description && <div className="mt-4 flex items-start gap-2.5 border-t border-line pt-4 text-sm">
            <Info size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
            <p className="whitespace-pre-line wrap-anywhere">{facility.description}</p>
          </div>}
        </section>
        <section className={card}>
          <h3 className={title}>Current rates</h3>
          {facility.rates.length ? <dl className="mt-3 grid gap-2">
            {facility.rates.map(rate => {
              const Icon = rate.unit === 'day_tour' ? Sun : rate.unit === 'overnight' ? Moon : ListCheck
              return <div key={rate.unit} className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-line px-3 py-2.5">
                <dt className="flex min-w-0 items-center gap-2 text-sm font-bold"><Icon size={19}
                  className={rate.unit === 'day_tour' ? 'shrink-0 text-[var(--status-amber-ink)]' : 'shrink-0 text-forest'} aria-hidden="true" />
                  <span className="wrap-anywhere">{Object.hasOwn(editableRates, rate.unit) ? editableRates[rate.unit] : rate.label}</span></dt>
                <dd className="ml-auto text-right text-base font-bold wrap-anywhere text-forest sm:text-lg">{formatFacilityRate(rate)}</dd>
              </div>
            })}
          </dl> : <p className="mt-3 text-sm text-muted">No current rates.</p>}
        </section>
      </div>
      {(facility.inclusions.length > 0 || facility.resortAccess.length > 0) && <div className={card}>
        <div className="grid gap-4 @min-[56rem]:grid-cols-2 @min-[56rem]:gap-0">
          {facility.inclusions.length > 0 && <div className={facility.resortAccess.length ? '@min-[56rem]:pr-5' : '@min-[56rem]:col-span-2'}>
            <AmenityList label={facility.category === 'rooms' ? 'Room inclusions' : 'Facility inclusions'} items={facility.inclusions} columns />
          </div>}
          {facility.resortAccess.length > 0 && <div className={facility.inclusions.length ?
            'border-t border-line pt-4 @min-[56rem]:border-t-0 @min-[56rem]:border-l @min-[56rem]:pt-0 @min-[56rem]:pl-5' : '@min-[56rem]:col-span-2'}>
            <AmenityList label="Resort access" items={facility.resortAccess} />
          </div>}
        </div>
      </div>}
      {actor.administrator && <FacilityPhotos facility={facility} />}
    </>}
  </section>
}
