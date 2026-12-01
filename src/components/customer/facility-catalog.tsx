'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, House, LayoutGrid, Moon, PartyPopper, Sun, Tent, Umbrella, Users } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { FacilityPhoto } from './facility-photo'
import { StatusBadge } from './status-badge'
import { bookingHref } from '@/lib/customer/booking-options'
import {
  catalogHref, facilityBase, facilityCapacityLabel, facilityCategories, visitTypes,
  type FacilityCategory, type ListedFacility,
} from '@/lib/customer/facility-options'

const categoryIcons = { rooms: House, cottages: Umbrella, camping: Tent, events: PartyPopper, other: LayoutGrid }
const categoryTab = 'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-ivory px-3 text-sm font-medium whitespace-nowrap text-forest/80 hover:border-forest sm:px-5 data-[state=active]:border-selected-border data-[state=active]:bg-sage data-[state=active]:text-forest'

function FacilityCard({ facility }: { facility: ListedFacility }) {
  const available = facility.operationalStatus === 'active' && !!facility.capacity && facility.rates.length > 0
  const path = `${facilityBase}/${facility.id}`
  const cover = facility.photos[0]
  return <article className="customer-panel facility-card">
    <div className="facility-card-cover">
      <FacilityPhoto photo={cover ? { ...cover, alt: cover.alt || facility.name } : null} className="facility-photo" fit="cover"
        sizes="auto, (min-width: 96rem) min(25vw, 400px), (min-width: 60rem) 33vw, (min-width: 39rem) 50vw, 100vw" hideLabel />
      <span className="facility-card-capacity">
        <Users size={16} aria-hidden />
        {facilityCapacityLabel(facility.minimumCapacity, facility.capacity)}
      </span>
    </div>
    <div className="facility-card-body">
      <h3 className="facility-card-name">{facility.name}</h3>
      {facility.rates.length > 0 ? <dl className="facility-card-rates">
        {facility.rates.map(({ type, price }) => <div key={type} className="facility-card-rate">
          <dt className="flex items-center gap-1.5">
            {type === 'day_tour'
              ? <Sun size={16} className="shrink-0 text-forest" aria-hidden />
              : <Moon size={16} className="shrink-0 text-forest" aria-hidden />}
            {visitTypes[type].label}
          </dt>
          <dd className={price ? 'facility-card-price' : 'text-sm font-semibold'}>{price?.replace(/^(₱[\d,]+)\.00$/, '$1') ?? 'Select a date'}</dd>
        </div>)}
      </dl> : <p className="facility-card-rates text-sm text-muted">Rates unavailable</p>}
      <div className="facility-card-actions">
        <Link className="customer-button" href={path} aria-label={`View Details for ${facility.name}`}>View Details</Link>
        {available
          ? <Link className="customer-button customer-primary" href={bookingHref(facility.id)} aria-label={`Book Now for ${facility.name}`}>
            Book Now <ArrowRight size={16} aria-hidden />
          </Link>
          : <span className="self-center justify-self-center"><StatusBadge status={facility.operationalStatus === 'maintenance' ? 'Maintenance' : 'Unavailable'} /></span>}
      </div>
    </div>
  </article>
}

export function FacilityCatalog({ facilities }: { facilities: ListedFacility[] }) {
  const tabList = useRef<HTMLDivElement>(null)
  const category = useSearchParams().get('category')
  const hasOther = facilities.some(facility => facility.category === 'other')
  const categories = (Object.keys(facilityCategories) as FacilityCategory[]).filter(key => key !== 'other' || hasOther)
  const current = categories.find(key => key === category) ?? 'rooms'
  const matches = facilities.filter(facility => facility.category === current)

  useEffect(() => {
    const list = tabList.current
    const selected = list?.querySelector('[aria-selected="true"]')
    if (!list || !selected) return

    const observer = new ResizeObserver(() => {
      const viewport = list.getBoundingClientRect()
      const tab = selected.getBoundingClientRect()
      const offset = tab.left < viewport.left ? tab.left - viewport.left : Math.max(0, tab.right - viewport.right)
      if (offset) list.scrollBy({ left: offset })
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [current])

  return <Tabs.Root value={current} onValueChange={value => {
    const next = categories.find(key => key === value)
    if (next) window.history.replaceState(null, '', catalogHref(next))
  }} className="pt-1 min-[1120px]:pt-3">
    <Tabs.List ref={tabList} aria-label="Facility category" className="facility-category-tabs motion-safe:scroll-smooth">
      {categories.map(key => {
        const Icon = categoryIcons[key]
        return <Tabs.Trigger key={key} value={key} className={categoryTab} data-focus-inset>
          <Icon size={16} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
          {facilityCategories[key]}
        </Tabs.Trigger>
      })}
    </Tabs.List>
    <Tabs.Content value={current} className="facility-catalog-results mt-2 sm:mt-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 min-[1120px]:mb-3 min-[1120px]:justify-start">
        <h2 className="text-lg font-bold text-[#0d402a] min-[1120px]:text-[21px]">{facilityCategories[current]}</h2>
        <p className="text-xs text-muted sm:text-[13px]">Rates per facility<span className="hidden sm:inline"> · Entrance fees are separate</span></p>
      </div>
      <p className="sr-only" role="status">{matches.length} facilities shown</p>
      {matches.length ? <div className="customer-facility-grid">{matches.map(facility => <FacilityCard key={facility.id} facility={facility} />)}</div>
        : <section className="customer-panel p-5" aria-label="No facilities"><h3 className="font-bold text-[#0d402a]">
          {!facilities.length ? 'No facilities have been published yet' : 'No facilities are listed in this category'}
        </h3><p className="mt-1 text-sm text-muted">
          {!facilities.length ? 'Check back when the resort publishes its facilities and rates.' : 'Choose another category or check back later.'}
        </p></section>}
    </Tabs.Content>
  </Tabs.Root>
}
