'use client'

import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Bath, CalendarDays, CarFront, Check, CookingPot, Droplets,
  House, ImageIcon, LifeBuoy, Mail, Map, MapPin, Menu, Moon, PartyPopper, Phone, Store, Sun, Tag,
  Tent, Ticket, TriangleAlert, Umbrella, UserRoundCheck, Users, Wallet, Waves, Wifi, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { Facility } from '@/data/facilities'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { facilityCategories, type FacilityImage } from '@/lib/customer/facility-options'
import { adultAdmission, cookingRentals, utensilSetInclusions, waterActivityRentals } from '@/data/visitor-rates'
import { publicSettingsDefaults, type SettingsValues } from '@/lib/admin/settings-fields'
import { BeforeYouVisit, EntranceFees, GettingHere, OtherVisitCosts } from '@/components/public/visitor-section'
import { ResortMap } from '@/components/public/resort-map'
import { FacilityDetailsDialog, type PublicFacilityRate } from './facility-details-dialog'
import { EditorialHeading, IconTile, VisitDisclosure, VisitNotice, landingAnchor, landingEyebrow as eyebrow,
  landingHeading as displayHeading, landingPhoto, landingSection as section, landingShell as shell } from './landing-layout'
import { useBrowserStorage } from '@/lib/use-browser-storage'
import { BrandLogo, defaultBrandLogo } from '@/components/shared/brand-logo'
import { bundledPark as image, bundledParkAlt as imageAlt, defaultWebsite, websiteDefaults, type PublicWebsite } from '@/lib/website-content'

// Match the landing shell's padding, column gap, and .78fr / 1fr split.
const heroSizes = '(min-width: 1440px) 710px, (min-width: 1280px) calc((100vw - 11rem) / 1.78), ' +
  '(min-width: 1024px) calc((100vw - 8rem) / 1.78), (min-width: 768px) calc(100vw - 5rem), calc(100vw - 2.5rem)'

const storageKey = 'reserba-angeland-demo-photos'
const categoryKeys = ['rooms', 'cottages', 'camping', 'events'] as const
const categoryIcons = { rooms: House, cottages: Umbrella, camping: Tent, events: PartyPopper }
const navigation = [['Facilities & Rates', '#facilities'], ['Amenities', '#explore'], ['Getting Here', '#getting-here'], ['Park Policies', '#policies']] as const
const amenities = [[Store, 'Resort store'], [CookingPot, 'Shared kitchen & grill'], [Bath, 'Shared restrooms'], [Wifi, '24/7 Piso WiFi'], [Droplets, 'Washing area']] as const

function photoKey(id: string, unit = 'main') { return `${id}:${unit}` }
function coverPhoto(facility: Facility) {
  return facility.photos ? facility.photos.find(photo => photo.isCover) ?? facility.photos[0] ?? null : undefined
}
function detailPhotos(facility: Facility, saved: Record<string, string>): FacilityImage[] {
  if (facility.photos) return facility.photos
  return [photoKey(facility.id), ...(facility.units || []).map(unit => photoKey(facility.id, unit))].map((key, index) => ({
    url: saved[key] || image,
    alt: saved[key] ? index === 0 ? facility.photoLabel : `${facility.name} · ${facility.units?.[index - 1]}` : 'Resort grounds',
    optimize: !saved[key],
  }))
}
function capacityFor(f: Facility) { return f.group && f.sleep ? `Group capacity: ${f.group} · Sleeping capacity: ${f.sleep}` : f.group ? `Group capacity: ${f.group}` : f.sleep ? `Sleeping capacity: ${f.sleep}` : f.capacity || '' }
function Photo({ photoId, label, className = '', saved = {}, published }: {
  photoId: string; label: string; className?: string; saved?: Record<string, string>; published?: FacilityImage | null
}) {
  const assigned = saved[photoId]
  const photo = published === undefined
    ? { url: assigned || image, alt: assigned ? `Photo of ${label}` : imageAlt, optimize: !assigned }
    : published && { ...published, alt: published.alt || label }
  const background = published === undefined ? 'border border-forest/10 bg-[#c4cec0]' : 'bg-sage'
  return <FacilityPhoto photo={photo} fit="cover" sizes="(max-width: 767px) 100vw, (max-width: 1536px) 60vw, 780px"
    className={`relative grid place-content-center justify-items-center gap-2 overflow-hidden text-sm text-muted ${background} ${className}`} />
}
function LabelIcon({ kind, children }: { kind: 'people' | 'check'; children: ReactNode }) {
  const Icon = kind === 'people' ? Users : Check
  return <span className="flex items-start gap-2"><Icon size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0 text-forest" /><span>{children}</span></span>
}
function ratesFor(facility: Facility): PublicFacilityRate[] {
  const rentalLabel = facility.photos ? 'Overnight' : facility.category === 'events' ? 'Pavilion rental'
    : facility.category === 'camping' ? facility.id === 'pitching' ? 'Tent pitching' : 'Tent rental'
      : 'Overnight'
  return [
    ...(facility.day ? [{ label: 'Day Tour', price: facility.day, icon: Sun }] : []),
    ...(facility.night ? [{ label: rentalLabel, price: facility.night, icon: rentalLabel === 'Overnight' ? Moon : Tag }] : []),
    ...(facility.addOn ? [{ label: 'Fixed add-on', price: facility.addOn, icon: Tag }] : []),
  ]
}
function RateRow({ facility }: { facility: Facility }) {
  const rates = ratesFor(facility)
  if (!rates.length) return null
  return <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-3">
    {rates.map(({ label, price, icon: Icon }) => {
      return <div key={label}><dt className="flex items-center gap-1.5 text-xs text-muted"><Icon size={14} aria-hidden className="text-forest" />{label}</dt>
        <dd className="mt-0.5 text-lg leading-tight font-bold text-forest tabular-nums">{price}</dd></div>
    })}
  </dl>
}
function VisitCosts() {
  return <aside aria-labelledby="visit-costs-title" className="mt-7 grid gap-6 rounded-panel border border-line bg-explore p-4 sm:p-6 lg:grid-cols-[1fr_1.12fr] lg:gap-10 lg:p-8">
    <div>
      <h3 id="visit-costs-title" className="font-display text-3xl leading-tight">Visit Costs</h3>
      <p className="mt-1 text-sm text-muted">Adult entrance fees ({adultAdmission.age})</p>
      <dl className="mt-4 grid gap-3 sm:flex sm:flex-wrap sm:gap-x-9">
        {([[Sun, 'Day Tour', adultAdmission.day], [Moon, 'Overnight', adultAdmission.overnight]] as const).map(([Icon, name, amount]) =>
          <div key={name}><dt className="flex items-center gap-1.5 text-xs text-muted"><Icon size={15} aria-hidden />{name}</dt>
            <dd><strong className="text-3xl leading-none font-bold text-forest tabular-nums">{amount}</strong> <span className="ml-1 text-xs">{adultAdmission.unit}</span></dd></div>)}
      </dl>
    </div>
    <div className="flex flex-col justify-between gap-3 text-sm">
      <ul className="grid gap-2">
        <li className="flex items-start gap-2"><Waves size={17} aria-hidden className="mt-0.5 shrink-0 text-forest" />Admission includes access to the swimming pool and falls.</li>
        <li className="flex items-start gap-2"><Tag size={17} aria-hidden className="mt-0.5 shrink-0 text-forest" />Facility rental is charged separately.</li>
        <li className="flex items-start gap-2 font-semibold"><UserRoundCheck size={17} aria-hidden className="mt-0.5 shrink-0 text-forest" />A tour guide is required for every visit to the falls.</li>
      </ul>
      <nav aria-label="Full visit cost tables" className="flex flex-wrap gap-x-4 gap-y-1">
        {([[Ticket, 'Entrance Fees', '#entrance-fees'], [CarFront, 'Parking Rates', '#parking-rates'], [Map, 'Tour Guide Rates', '#tour-guide-rates']] as const).map(([Icon, label, href]) =>
          <a href={href} key={href} className={landingAnchor + ' text-xs'}><Icon size={15} aria-hidden />{label}</a>)}
      </nav>
    </div>
  </aside>
}

function FacilityCard({ facility, saved, featured = false, onDetails }: {
  facility: Facility; saved: Record<string, string>; featured?: boolean; onDetails: (trigger: HTMLButtonElement) => void
}) {
  const capacity = capacityFor(facility)
  return <article data-facility-id={facility.id} className={`flex min-w-0 flex-col ${featured ? 'md:col-span-2 lg:col-span-1' : ''}`}>
    <Photo photoId={photoKey(facility.id)} label={facility.photoLabel} saved={saved} published={coverPhoto(facility)}
      className={`${landingPhoto} aspect-video w-full ${featured ? 'lg:min-h-[24rem] lg:flex-1 lg:basis-0 xl:rounded-bl-[4rem]' : ''}`} />
    <div className="mt-2 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="font-display text-[clamp(1.5rem,2.3vw,2rem)] leading-tight wrap-anywhere">{facility.name}</h3>
        {capacity && <p className="mt-1 text-xs wrap-anywhere text-muted"><LabelIcon kind="people">{capacity}</LabelIcon></p>}
      </div>
      <button type="button" onClick={event => onDetails(event.currentTarget)}
        className={landingAnchor + ' shrink-0 text-xs'}>View Details <ArrowUpRight size={14} aria-hidden /></button>
    </div>
    <RateRow facility={facility} />
    {facility.tag && <span className="mt-2 text-xs font-bold text-forest">{facility.tag}</span>}
  </article>
}

function Brand({ logoSrc, websiteName }: { logoSrc: string; websiteName: string }) {
  return <a href="#top" aria-label={`${websiteName}, back to top`} className="inline-flex min-h-11 min-w-0 items-center gap-2 text-forest">
    <BrandLogo src={logoSrc} />
    <span className="min-w-0"><strong title={websiteName} className="block truncate text-xs font-bold tracking-wide sm:text-sm">{websiteName}</strong>
      <small className="block text-[9px] leading-tight tracking-wider">KARETA FALLS NATURE PARK</small></span>
  </a>
}

function RentalRates({ title, rows, showConditions = false }: {
  title: string; rows: readonly (readonly [item: string, rate: string, conditions?: string])[]; showConditions?: boolean
}) {
  return <table aria-label={title} className="w-full border-collapse text-left text-sm leading-snug">
    <thead className="text-xs text-muted"><tr className="border-b border-line">
      <th scope="col" className="pb-2">Rental item</th>
      <th scope="col" className="px-2 pb-2 text-right">Rate</th>
      {showConditions && <th scope="col" className="pb-2 pl-1">Conditions</th>}
    </tr></thead>
    <tbody>{rows.map(([item, rate, conditions]) => <tr key={item} className="border-b border-line align-top">
      <th scope="row" className="py-2 font-medium">{item}</th>
      <td className="whitespace-nowrap px-2 py-2 text-right font-bold text-forest tabular-nums">{rate}</td>
      {showConditions && <td className="py-2 pl-1 text-muted">{conditions}</td>}
    </tr>)}</tbody>
  </table>
}

function GroundsRentals() {
  return <div className="grid items-start gap-4 xl:grid-cols-2 xl:gap-6">
    <VisitDisclosure icon={Waves} title="Water Activity Rentals">
      <RentalRates title="Water activity rental rates" rows={waterActivityRentals} showConditions />
      <VisitNotice icon={LifeBuoy}>
        <h4 className="font-bold text-forest">Life Vest Policy</h4>
        <p className="mt-1">Wearing a life vest is required when swimming at the falls. Customers who know how to swim or choose not to wear a life vest must sign the resort&apos;s Life Vest Waiver of Liability.</p>
      </VisitNotice>
    </VisitDisclosure>
    <VisitDisclosure icon={CookingPot} title="Cooking Equipment & Utensil Rentals">
      <RentalRates title="Cooking equipment and utensil rental rates" rows={cookingRentals} />
      <h4 className="font-bold text-forest">Complete Utensil Set Inclusions</h4>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1">{utensilSetInclusions.map(item =>
        <li className="flex items-start gap-1.5" key={item}><Check size={14} aria-hidden className="mt-0.5 shrink-0 text-forest" />{item}</li>)}</ul>
      <VisitNotice icon={TriangleAlert} warning>
        <h4 className="font-bold">Kitchen Safety Policy</h4>
        <p className="mt-1">Knives may only be used in the designated common kitchen area. Bringing or using knives inside rooms, cottages, and other resort areas is strictly prohibited.</p>
      </VisitNotice>
    </VisitDisclosure>
  </div>
}

export default function LandingPage({ settings = publicSettingsDefaults, facilities = [], website = defaultWebsite }: {
  settings?: SettingsValues; facilities?: Facility[]; website?: PublicWebsite
} = {}) {
  const logoSrc = website.logo?.url ?? defaultBrandLogo
  const websiteName = website.copy.branding.heading
  const { hero, copy } = website
  const [menuOpen, setMenuOpen] = useState(false)
  const [category, setCategory] = useState('rooms')
  const [selectedFacilityId, setSelectedFacilityId] = useState<string | null>(null)
  const selectedFacility = facilities.find(facility => facility.id === selectedFacilityId)
  const detailsOrigin = useRef<{ trigger: HTMLButtonElement; scrollTop: number } | null>(null)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const galleryTrigger = useRef<HTMLButtonElement>(null)
  const storedPhotos = useBrowserStorage(storageKey)
  const gallery: [key: string, label: string, photo?: FacilityImage | null][] = [
    ...website.gallery.map((photo, index): [string, string, FacilityImage] => [`park-${index}`, photo.alt, photo]),
    ...facilities.slice(0, 6).map((facility): [string, string, FacilityImage | null | undefined] =>
      [photoKey(facility.id), facility.name, coverPhoto(facility) ?? null]),
  ]
  const saved = useMemo<Record<string, string>>(() => { try { return JSON.parse(storedPhotos || '{}') || {} } catch { return {} } }, [storedPhotos])
  const clearBookingSelection = () => sessionStorage.removeItem('reserba-selected-facility')
  const openDetails = (facility: Facility, trigger: HTMLButtonElement) => {
    detailsOrigin.current = { trigger, scrollTop: window.scrollY }
    setSelectedFacilityId(facility.id)
  }
  const restoreDetailsFocus = () => {
    const origin = detailsOrigin.current
    if (!origin?.trigger.isConnected) return
    origin.trigger.focus({ preventScroll: true })
    if (window.scrollY !== origin.scrollTop) window.scrollTo({ top: origin.scrollTop, behavior: 'instant' })
  }
  const selectCategoryByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = categoryKeys.indexOf(category as (typeof categoryKeys)[number])
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? categoryKeys.length - 1
      : event.key === 'ArrowRight' ? (current + 1) % categoryKeys.length
        : event.key === 'ArrowLeft' ? (current + categoryKeys.length - 1) % categoryKeys.length : -1
    if (next < 0) return
    event.preventDefault()
    setCategory(categoryKeys[next])
    document.getElementById(`facility-tab-${categoryKeys[next]}`)?.focus()
  }
  const categoryFacilities = facilities.filter(facility => facility.category === category)
  const featuredRooms = category === 'rooms' && categoryFacilities.length >= 3
  const renderCard = (facility: Facility, featured = false) => <FacilityCard key={facility.id} facility={facility}
    featured={featured} saved={saved} onDetails={trigger => openDetails(facility, trigger)} />

  return <>
    <a href="#main" className="absolute -top-24 left-3 z-[100] bg-lime p-3 focus:top-3">Skip to content</a>
    <header id="top" className="relative border-b border-line bg-ivory">
      <div className={`${shell} flex min-h-16 items-center justify-between gap-3 lg:min-h-[4.5rem] lg:gap-5`}>
        <Brand logoSrc={logoSrc} websiteName={websiteName} />
        <nav aria-label="Main navigation" className="ml-auto hidden shrink-0 items-center gap-4 lg:flex xl:gap-7">
          {navigation.map(([label, href]) => <a key={href} href={href} className="flex min-h-11 items-center whitespace-nowrap text-xs font-semibold hover:text-forest xl:text-sm">{label}</a>)}
        </nav>
        <div className="hidden shrink-0 items-center gap-1.5 lg:flex">
          <Button variant="ghost" asChild className="min-h-11"><Link href="/sign-in">Sign In</Link></Button>
          <Button asChild className="min-h-11"><Link href="/sign-in" onClick={clearBookingSelection}>Book a Visit <ArrowUpRight size={16} aria-hidden /></Link></Button>
        </div>
        <button type="button" aria-expanded={menuOpen} aria-controls="mobile-nav" onClick={() => setMenuOpen(!menuOpen)}
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-control px-2 text-sm font-semibold text-forest lg:hidden">
          Menu {menuOpen ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
        </button>
      </div>
      <nav id="mobile-nav" aria-label="Mobile navigation" hidden={!menuOpen} className="border-t border-line lg:hidden">
        <div className={`${shell} flex flex-col pt-1 pb-4`}>
          {navigation.map(([label, href]) => <a key={href} href={href} onClick={() => setMenuOpen(false)}
            className="flex min-h-11 items-center border-b border-line text-sm font-semibold text-forest">{label}</a>)}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild className="min-h-11"><Link href="/sign-in">Sign In</Link></Button>
            <Button asChild className="min-h-11"><Link href="/sign-in" onClick={clearBookingSelection}>Book a Visit <ArrowUpRight size={16} aria-hidden /></Link></Button>
          </div>
        </div>
      </nav>
    </header>
    <main id="main">
      <section aria-labelledby="hero-title" className={`${shell} grid items-center gap-6 pt-7 md:gap-8 md:pt-10 lg:grid-cols-[.78fr_1fr] lg:gap-12 xl:gap-16`}>
        <div className="min-w-0">
          <h1 id="hero-title" className="font-display text-[clamp(2.8rem,5.5vw,5.25rem)] leading-[.96] tracking-tight wrap-anywhere">
            {copy.landing.heading === websiteDefaults.landing.heading ? <>Spend a day by <em className="block text-forest sm:inline lg:block">Kareta Falls.</em></> : copy.landing.heading}
          </h1>
          <p className="mt-4 max-w-[30rem] whitespace-pre-line text-sm leading-relaxed wrap-anywhere text-muted sm:text-base md:mt-6">{copy.landing.description}</p>
          <div className="mt-5 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-5 md:mt-7">
            <Button asChild className="min-h-11 w-full sm:w-fit"><Link href="/sign-in" onClick={clearBookingSelection}>
              <CalendarDays size={16} aria-hidden />Book a Visit <ArrowUpRight size={16} aria-hidden />
            </Link></Button>
            <a href="#facilities" className={landingAnchor}>Browse Facilities &amp; Rates <ArrowUpRight size={15} aria-hidden /></a>
          </div>
        </div>
        <FacilityPhoto photo={hero ? { ...hero, alt: hero.alt || imageAlt, optimize: hero.url.startsWith('/') || hero.optimize }
          : { url: image, alt: imageAlt, optimize: true }}
          fit="cover" sizes={heroSizes} eager fetchPriority="high"
          className={`relative grid aspect-video place-content-center justify-items-center gap-2 bg-sage sm:aspect-[8/5] lg:aspect-[1.3] lg:rounded-bl-[5rem] ${landingPhoto}`} />
      </section>

      <section id="facilities" aria-labelledby="facilities-title" className={section}>
        <div className={shell}>
          <EditorialHeading id="facilities-title" index="01 / PLAN YOUR STAY" heading={<>A place for <em className="text-forest">every kind of visit.</em></>}
            intro="From a quiet day beside the water to a night under the trees. Find your space, then see exactly what it costs." />
          <VisitCosts />
          <div role="tablist" aria-label="Facility categories" onKeyDown={selectCategoryByKey}
            className="mt-7 flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain py-2 [scrollbar-width:thin] md:mt-10">
            {categoryKeys.map(key => {
              const Icon = categoryIcons[key]
              return <button key={key} id={`facility-tab-${key}`} type="button" role="tab" aria-selected={category === key}
                aria-controls="facility-panel" tabIndex={category === key ? 0 : -1} data-state={category === key ? 'active' : 'inactive'} onClick={() => setCategory(key)}
                onFocus={event => event.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })}
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-field px-3 text-sm font-semibold whitespace-nowrap text-muted hover:bg-explore focus-visible:-outline-offset-2 data-[state=active]:border-selected-border data-[state=active]:bg-[var(--status-green-bg)] data-[state=active]:text-forest sm:px-4">
                <Icon size={17} className="shrink-0" aria-hidden />{facilityCategories[key]}
              </button>
            })}
          </div>
          <div id="facility-panel" role="tabpanel" aria-labelledby={`facility-tab-${category}`} tabIndex={0} className="mt-5 md:mt-7">
            {categoryFacilities.length === 0 ? <p className="text-sm text-muted">No facilities are currently listed in this category.</p> : <>
              <p className="mb-4 text-xs text-muted">Rates per facility · Entrance fees are separate</p>
              {featuredRooms && <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-8">
                {renderCard(categoryFacilities[0], true)}
                <div className="contents lg:grid lg:gap-6">{categoryFacilities.slice(1, 3).map(facility => renderCard(facility))}</div>
              </div>}
              <div className={`grid gap-6 md:grid-cols-2 ${category === 'cottages' ? '' : 'lg:grid-cols-3'} ${featuredRooms
                ? 'mt-6 md:[&>article:last-child:nth-child(odd)]:col-span-2 lg:[&>article:last-child:nth-child(odd)]:col-span-1' : ''}`}>
                {categoryFacilities.slice(featuredRooms ? 3 : 0).map(facility => renderCard(facility))}
              </div>
            </>}
          </div>
        </div>
      </section>
      <EntranceFees />

      <section id="explore" aria-labelledby="explore-title" className={`${section} bg-explore`}>
        <div className={shell}>
          <EditorialHeading index="02 / AROUND THE PARK" id="explore-title"
            heading={copy.gallery.heading === websiteDefaults.gallery.heading ? <>More than a <em className="text-forest">view of the falls.</em></> : copy.gallery.heading}
            intro={copy.gallery.description} />
          {!!website.gallery.length && <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6" data-website-gallery>
            {website.gallery.slice(0, 3).map((photo, index) => {
              const featured = index === 0 && website.gallery.length >= 3
              const Icon = /kawa|bath/i.test(photo.alt) ? Bath : /pool|falls/i.test(photo.alt) ? Waves : ImageIcon
              return <figure key={index} className={`flex min-w-0 flex-col ${featured ? 'md:col-span-2 lg:col-span-1 lg:row-span-2' : ''}`}>
                <Photo photoId={String(index)} label="Resort grounds" published={photo}
                  className={`${landingPhoto} aspect-video ${featured ? 'lg:aspect-auto lg:min-h-[22rem] lg:flex-1 lg:rounded-bl-[4rem]' : ''}`} />
                {photo.alt && <figcaption className="mt-2 flex items-start gap-2 text-sm font-semibold wrap-anywhere text-forest">
                  <Icon size={16} aria-hidden className="mt-0.5 shrink-0" />{photo.alt}
                </figcaption>}
                {photo.url === image && ['Swimming pool & falls', 'Kawa Bath', 'The falls'].includes(photo.alt) &&
                  <p className="mt-0.5 text-xs text-muted">{photo.alt === 'Kawa Bath' ? 'Free · First Come, First Served' : 'Included with Admission'}</p>}
              </figure>
            })}
          </div>}
          {!!gallery.length && <Button ref={galleryTrigger} type="button" variant="outline" onClick={() => setGalleryOpen(true)}
            className="mt-4 min-h-11 w-full border-forest bg-transparent text-forest sm:w-fit">
            <ImageIcon size={16} aria-hidden />View Photos <ArrowUpRight size={15} aria-hidden />
          </Button>}
        </div>
        <section aria-labelledby="grounds-title" className="mt-10 border-t border-line pt-10 md:mt-14 md:pt-14">
          <div className={shell}>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:gap-12">
              <div><p className={eyebrow}>ON THE GROUNDS</p><h3 id="grounds-title" className="mt-3 max-w-xl font-display text-[clamp(2rem,3.1vw,3rem)] leading-none">Everything for a full day outdoors.</h3></div>
              <ul className="grid gap-x-6 md:grid-cols-2">
                {amenities.map(([icon, label]) => <li key={label} className="flex items-center gap-3 border-b border-line py-2 text-sm"><IconTile icon={icon} />{label}</li>)}
              </ul>
            </div>
            <div className="mt-7 md:mt-9"><GroundsRentals /></div>
          </div>
        </section>
      </section>

      <GettingHere settings={settings} />
      <OtherVisitCosts />
      <ResortMap photos={website.maps} copy={copy.location} />
      <section id="how-to-book" aria-labelledby="book-title" className={`${section} bg-forest text-ivory`}>
        <div className={`${shell} grid gap-6 lg:grid-cols-[.88fr_1fr] lg:gap-12`}>
          <div><p className={`${eyebrow} text-lime!`}>04 / THE NEXT STEP</p>
            <h2 id="book-title" className={`mt-3 ${displayHeading}`}>Your visit starts <em className="text-lime">here.</em></h2></div>
          <div>
            <p className="max-w-2xl font-display text-[clamp(1.5rem,2.25vw,1.95rem)] leading-tight">Explore every photo, rate, and park detail before deciding. When you&apos;re ready, sign in or create a customer account to start a reservation request.</p>
            <ol className="my-6 grid gap-4 sm:grid-cols-3 lg:gap-5">
              {([[House, 'Choose your space', 'Pick a facility that fits your group.'],
                [CalendarDays, 'Request a date', 'Reservation requests are subject to resort approval.'],
                [Wallet, 'Prepare payment', 'Ask the resort about payment for your reservation.']] as const).map(([Icon, title, text]) =>
                <li key={title} className="border-t border-ivory/35 pt-3">
                  <span className="grid size-8 place-items-center rounded-control bg-ivory/10 text-lime"><Icon size={17} aria-hidden /></span>
                  <strong className="mt-2 block text-sm">{title}</strong><p className="mt-1 text-xs text-ivory/85">{text}</p>
                </li>)}
            </ol>
            <Button asChild className="min-h-11 w-full border-lime bg-lime text-forest hover:bg-ivory sm:w-fit">
              <Link href="/sign-in" onClick={clearBookingSelection}><CalendarDays size={16} aria-hidden />Book a Visit <ArrowUpRight size={16} aria-hidden /></Link>
            </Button>
          </div>
        </div>
      </section>
      <BeforeYouVisit bookingPolicy={settings.bookingPolicyText} />
    </main>
    <footer className="border-t border-ivory/15 bg-forest py-8 text-ivory md:pt-12">
      <div className={shell}>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-[1.3fr_.85fr_1fr] lg:gap-10">
          <div className="min-w-0 wrap-anywhere sm:col-span-2 lg:col-span-1">
            <a href="#top" className="inline-flex min-h-11 items-center text-xl font-bold">{websiteName}</a>
            <p className="mt-1 flex items-start gap-2 text-sm text-ivory/85"><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span className="whitespace-pre-line">{settings.publicName}{settings.publicAddress && <><br />{settings.publicAddress}</>}</span>
            </p>
            {settings.publicDescription && <p className="mt-2 whitespace-pre-line text-sm text-ivory/85">{settings.publicDescription}</p>}
          </div>
          <nav aria-label="Plan your visit">
            <h2 className="text-xs font-bold tracking-widest uppercase">Plan your visit</h2>
            <ul className="mt-2">{[navigation[0], navigation[2], ['Resort Map', '#resort-map'], navigation[3]].map(([label, href]) =>
              <li key={href}><a href={href} className="flex min-h-11 items-center text-sm text-ivory/90 hover:underline">{label}</a></li>)}</ul>
          </nav>
          <div className="min-w-0 wrap-anywhere">
            <h2 className="text-xs font-bold tracking-widest uppercase">Stay in touch</h2>
            <ul className="mt-2 text-sm text-ivory/90 [&_a]:flex [&_a]:min-h-11 [&_a]:items-center [&_a]:gap-2 [&_a:hover]:underline [&_svg]:shrink-0">
              {settings.contactPhone && <li><a href={`tel:${settings.contactPhone.replace(/[^+\d]/g, '')}`}><Phone size={16} aria-hidden />Call or text {settings.contactPhone}</a></li>}
              <li><a href="https://www.facebook.com/AngelandKaretaFallsNatureParkOfficialPage" target="_blank" rel="noopener noreferrer">
                <ArrowUpRight size={16} aria-hidden />Angeland Kareta Falls Nature Park (Official Page-New)
              </a></li>
              {settings.contactEmail && <li><a href={`mailto:${encodeURIComponent(settings.contactEmail).replace('%40', '@')}`}><Mail size={16} aria-hidden />{settings.contactEmail}</a></li>}
            </ul>
          </div>
        </div>
        <div className="mt-7 flex flex-wrap justify-between gap-2 border-t border-ivory/30 pt-4 text-xs wrap-anywhere text-ivory/85">
          <span>&copy; {new Date().getFullYear()} {websiteName}</span><span>Made for the journey to Kareta Falls.</span>
        </div>
      </div>
    </footer>
    {selectedFacility && <FacilityDetailsDialog key={selectedFacility.id} facility={selectedFacility} capacity={capacityFor(selectedFacility)}
      photos={detailPhotos(selectedFacility, saved)} rates={ratesFor(selectedFacility)}
      onClose={() => setSelectedFacilityId(null)} onRestoreFocus={restoreDetailsFocus} />}
    <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}><DialogContent onCloseAutoFocus={event => { event.preventDefault(); galleryTrigger.current?.focus() }} className="max-h-[90vh] w-[min(720px,calc(100%-32px))] max-w-none gap-0 overflow-auto rounded-control border-0 bg-ivory p-10 shadow-dialog sm:max-w-none max-[600px]:p-[25px] max-[600px]:px-5"><p className={eyebrow}>THE PLACE IN PICTURES</p><DialogTitle className="my-4 font-display text-[clamp(42px,5vw,60px)] font-normal leading-[.98]">Explore <em className="text-forest">the park.</em></DialogTitle><DialogDescription className="sr-only">Photos of the resort grounds, amenities, and accommodations.</DialogDescription><div className="grid grid-cols-2 gap-5 max-[600px]:gap-[10px]">{gallery.map(([key, label, published]) => <figure key={key}><Photo photoId={key} label={label || 'Resort grounds'} published={published} className="h-[190px] max-[600px]:h-[130px]" />{label && <figcaption className="mt-[6px] wrap-anywhere text-xs">{label}</figcaption>}</figure>)}</div></DialogContent></Dialog>
  </>
}
