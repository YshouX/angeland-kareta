'use client'

import { useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { ArrowUpRight, BedDouble, BriefcaseMedical, CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck,
  CookingPot, Expand, Fan, Layers, ShieldCheck, Snowflake, Users, X, type LucideIcon } from 'lucide-react'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { Facility } from '@/data/facilities'
import type { FacilityImage } from '@/lib/customer/facility-options'

const frame = 'flex max-h-[min(45rem,calc(100dvh-1rem))] w-full max-w-[min(62.5rem,calc(100%-1rem))] flex-col gap-0 overflow-hidden rounded-panel border-line p-0 shadow-dialog sm:max-h-[min(45rem,calc(100dvh-2rem))] sm:max-w-[min(62.5rem,calc(100%-2rem))]'
const iconButton = 'grid size-11 shrink-0 place-items-center rounded-full border border-line bg-ivory text-forest hover:bg-sage'
const photoFrame = 'relative grid place-content-center justify-items-center gap-2 overflow-hidden bg-sage text-xs text-muted'

export type PublicFacilityRate = { label: string; price: string; icon: LucideIcon }

function galleryIndex(event: KeyboardEvent, current: number, count: number) {
  if (event.key === 'ArrowLeft') return current - 1
  if (event.key === 'ArrowRight') return current + 1
  if (event.key === 'Home') return 0
  if (event.key === 'End') return count - 1
  return null
}

function FacilityPhotos({ name, photos }: { name: string; photos: FacilityImage[] }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const thumbnailRef = useRef<HTMLDivElement>(null)
  const enlargeRef = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<{ url: string; index: number }>()
  const [viewerHeight, setViewerHeight] = useState<number | null>(null)
  const found = selected && photos[selected.index]?.url === selected.url ? selected.index
    : photos.findIndex(photo => photo.url === selected?.url)
  const active = found < 0 ? Math.max(0, photos.findIndex(photo => photo.isCover)) : found
  const photo = photos[active]
  const multiple = photos.length > 1
  const count = `${active + 1} / ${photos.length}`

  const alignTrack = useEffectEvent(() => {
    const track = trackRef.current
    if (track?.clientWidth) track.scrollLeft = active * track.clientWidth
  })
  useLayoutEffect(() => {
    const track = trackRef.current
    if (!track) return
    alignTrack()
    if (typeof ResizeObserver === 'undefined') return
    const resize = new ResizeObserver(() => alignTrack())
    resize.observe(track)
    return () => resize.disconnect()
  }, [photos])

  useLayoutEffect(() => {
    const list = thumbnailRef.current
    const thumbnail = list?.children[active]
    if (!list || !thumbnail) return
    const visible = list.getBoundingClientRect()
    const target = thumbnail.getBoundingClientRect()
    if (target.left < visible.left + 4) list.scrollLeft -= visible.left + 4 - target.left
    else if (target.right > visible.right - 4) list.scrollLeft += target.right - visible.right + 4
  }, [active])

  const select = (position: number) => {
    const index = (position + photos.length) % photos.length
    const track = trackRef.current
    if (track) track.scrollLeft = index * track.clientWidth
    setSelected({ url: photos[index].url, index })
  }
  const moveWithKeys = (event: KeyboardEvent) => {
    if (!multiple) return
    const index = galleryIndex(event, active, photos.length)
    if (index === null) return
    event.preventDefault()
    select(index)
  }

  return <section aria-label="Photo gallery" className="grid min-w-0 self-start gap-2 @min-[54rem]:sticky @min-[54rem]:top-0">
    <div className="relative overflow-hidden rounded-panel bg-sage">
      {photo ? <>
        <div ref={trackRef} tabIndex={multiple ? 0 : undefined} aria-label={multiple ? 'Facility photos. Use arrow keys to switch photographs.' : undefined}
          className="flex aspect-[3/2] snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus-visible:-outline-offset-2"
          onKeyDown={moveWithKeys}
          onScroll={event => {
            const track = event.currentTarget
            const index = Math.round(track.scrollLeft / track.clientWidth)
            if (photos[index] && index !== active) setSelected({ url: photos[index].url, index })
          }}>
          {photos.map((item, index) => <div key={item.url + ':' + index} aria-hidden={index !== active} className="h-full w-full shrink-0 snap-start">
            <FacilityPhoto photo={{ ...item, alt: item.alt || name }} fit="cover" eager={index === active}
              sizes="(min-width: 900px) 540px, 100vw" className={`${photoFrame} h-full`} />
          </div>)}
        </div>
        {multiple && <>
          <button type="button" className={`${iconButton} absolute inset-s-2 top-1/2 -translate-y-1/2`} aria-label="Previous photo"
            onClick={() => select(active - 1)}><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" className={`${iconButton} absolute inset-e-2 top-1/2 -translate-y-1/2`} aria-label="Next photo"
            onClick={() => select(active + 1)}><ChevronRight size={20} aria-hidden /></button>
        </>}
        <button ref={enlargeRef} type="button" className={`${iconButton} absolute end-2 top-2`}
          aria-label={`Enlarge photo: ${photo.alt || name}`}
          onClick={event => setViewerHeight(event.currentTarget.closest('[role="dialog"]')?.getBoundingClientRect().height || 720)}>
          <Expand size={18} aria-hidden />
        </button>
        {multiple && <span aria-live="polite" aria-atomic="true" className="pointer-events-none absolute start-2 bottom-2 rounded-full bg-forest/90 px-2.5 py-1 text-xs font-semibold text-ivory">
          {count}
        </span>}
      </> : <FacilityPhoto photo={null} fit="cover" className={`${photoFrame} aspect-[3/2]`} />}
    </div>
    {multiple && <div ref={thumbnailRef} role="group" aria-label="Choose a photo"
      className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:none]">
      {photos.map((item, index) => <button key={item.url + ':' + index} type="button" aria-label={`Show photo ${index + 1} of ${photos.length}`}
        aria-current={index === active ? 'true' : undefined} onClick={() => select(index)}
        className="w-17 shrink-0 overflow-hidden rounded-field opacity-75 outline-2 outline-offset-1 outline-transparent hover:opacity-100 aria-[current=true]:opacity-100 aria-[current=true]:outline-forest @min-[30rem]:w-21">
        <FacilityPhoto photo={{ ...item, alt: '' }} fit="cover" sizes="84px" hideLabel className={`${photoFrame} aspect-[4/3]`} />
      </button>)}
    </div>}
    {photo?.alt && photo.alt !== name && <p className="text-xs wrap-anywhere text-muted">{photo.alt}</p>}
    <Dialog open={viewerHeight !== null && !!photo} onOpenChange={open => { if (!open) setViewerHeight(null) }}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={event => {
        event.preventDefault()
        enlargeRef.current?.focus({ preventScroll: true })
      }} onKeyDown={moveWithKeys} style={viewerHeight === null ? undefined : { height: viewerHeight }}
        className={`${frame} z-[60] bg-[var(--color-portal-green)] text-ivory`}>
        {photo && <>
          <header className="flex shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-5">
            <div className="min-w-0">
              <DialogTitle aria-label={`Full-size photo · ${name}`} className="font-display text-2xl leading-tight font-normal wrap-anywhere">{name}</DialogTitle>
              <DialogDescription aria-live="polite" className="mt-1 text-xs wrap-anywhere text-ivory/90">
                {photo.alt && photo.alt !== name && `${photo.alt} · `}Photo {count}
              </DialogDescription>
            </div>
            <DialogClose aria-label="Close enlarged photo" className={iconButton}><X size={19} aria-hidden /></DialogClose>
          </header>
          <div className={`relative min-h-0 flex-1 px-3 pb-3 sm:px-5 sm:pb-5 ${multiple ? 'sm:mx-11' : ''}`}>
            <FacilityPhoto photo={{ ...photo, alt: photo.alt || name }} fit="contain" eager sizes="(min-width: 1050px) 960px, 100vw"
              imageClassName="rounded-field" className="relative grid h-full place-content-center justify-items-center text-sm text-ivory" />
          </div>
          {multiple && <nav aria-label="Facility photo gallery" className="flex shrink-0 justify-between gap-2 px-3 pb-3 sm:px-5">
            <button type="button" aria-label="Previous photo" className={`${iconButton} sm:absolute sm:start-3 sm:top-1/2 sm:-translate-y-1/2`}
              onClick={() => select(active - 1)}><ChevronLeft size={20} aria-hidden /></button>
            <button type="button" aria-label="Next photo" className={`${iconButton} sm:absolute sm:end-3 sm:top-1/2 sm:-translate-y-1/2`}
              onClick={() => select(active + 1)}><ChevronRight size={20} aria-hidden /></button>
          </nav>}
        </>}
      </DialogContent>
    </Dialog>
  </section>
}

const inclusionIcons = [
  [/air[- ]?condition/i, Snowflake], [/mattress|pillow|bed/i, BedDouble], [/blanket/i, Layers], [/fans?\b/i, Fan],
  [/mosquito/i, ShieldCheck], [/first aid/i, BriefcaseMedical], [/grill|kitchen|utensil/i, CookingPot], [/full access/i, CircleCheck],
] as const

function FacilityInclusions({ facility }: { facility: Facility }) {
  const items = facility.inclusions ?? []
  const access = facility.resortAccess ?? items.filter(item => item.startsWith('Full access to resort facilities') || item.startsWith('Free use of'))
  const inclusions = facility.resortAccess ? items : items.filter(item => !access.includes(item))
  if (!inclusions.length && !access.length) return null
  const type = { cottages: 'Cottage', camping: 'Tent', events: 'Pavilion', rooms: facility.name.includes('Hut') ? 'Hut' : 'Room' }[facility.category]
  const groups: [string, string[]][] = [[`${type} inclusions`, inclusions], ['Resort access', access]]
  return <section aria-label="Inclusions and access">
    <h3 className="flex items-center gap-2 font-display text-2xl leading-tight text-forest"><Check size={20} aria-hidden />Inclusions &amp; access</h3>
    <div className="mt-3 grid gap-4 @min-[35rem]:grid-cols-2 @min-[54rem]:grid-cols-1">
      {groups.map(([title, entries]) => entries.length > 0 &&
        <div key={title}>
          <h4 className="text-xs font-bold tracking-wide text-forest uppercase">{title}</h4>
          <ul className="mt-1 divide-y divide-line">
            {entries.map((item, index) => {
              const Icon = inclusionIcons.find(([pattern]) => pattern.test(item))?.[1] ?? Check
              return <li key={item + ':' + index} className="flex items-start gap-2.5 py-2 text-sm wrap-anywhere">
                <Icon size={17} className="mt-0.5 shrink-0 text-forest" aria-hidden />{item}
              </li>
            })}
          </ul>
        </div>)}
    </div>
  </section>
}

export function FacilityDetailsDialog({ facility, capacity, photos, rates, onClose, onRestoreFocus }: {
  facility: Facility; capacity: string; photos: FacilityImage[]; rates: PublicFacilityRate[]
  onClose: () => void; onRestoreFocus: () => void
}) {
  return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent showCloseButton={false} onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus() }}
      className={`${frame} @container bg-ivory text-ink`}>
      <header data-slot="facility-dialog-header" className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-3.5 py-3 sm:px-5 @min-[54rem]:px-6">
        <div className="min-w-0">
          <DialogTitle className="font-display text-[clamp(1.625rem,3vw,2rem)] leading-tight font-normal wrap-anywhere text-ink">{facility.name}</DialogTitle>
          <DialogDescription className="sr-only">Photos, rates, and booking information for {facility.name}.</DialogDescription>
          {capacity && <p className="mt-1 flex items-start gap-2 text-sm text-muted"><Users size={16} className="mt-0.5 shrink-0" aria-hidden />{capacity}</p>}
        </div>
        <DialogClose aria-label="Close facility details" className={iconButton}><X size={19} aria-hidden /></DialogClose>
      </header>
      <div data-slot="facility-dialog-scroll" className="grid min-h-0 min-w-0 content-start gap-5 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5
        @min-[54rem]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @min-[54rem]:gap-7 @min-[54rem]:p-6">
        <FacilityPhotos name={facility.name} photos={photos} />
        <div className="grid min-w-0 content-start gap-4">
          {rates.length ? <dl aria-label="Rates" className={`grid gap-2 ${rates.length > 1 ? 'grid-cols-2' : ''}`}>
            {rates.map(({ label, price, icon: Icon }) =>
              <div key={label} className="grid min-w-0 content-start gap-1 rounded-panel bg-sage p-3 sm:p-4">
                <dt className="flex items-start gap-1.5 text-sm font-semibold wrap-anywhere"><Icon size={16} className="mt-0.5 shrink-0 text-forest" aria-hidden />{label}</dt>
                <dd className="text-[clamp(1.15rem,2.4vw,1.5rem)] leading-tight font-bold wrap-anywhere text-forest tabular-nums">{price}
                  {label !== 'Fixed add-on' && /^₱[\d,.]+$/.test(price) && <span className="mt-1 block text-xs font-normal text-muted">per facility</span>}
                </dd>
              </div>)}
          </dl> : <p className="rounded-panel bg-sage p-3 text-sm text-muted">Rates are currently unavailable.</p>}
          <p className="text-sm">Entrance fees and other charges are separate.
            <small className="mt-1 block text-xs text-muted">Rates are subject to change without prior notice.</small>
          </p>
          {facility.description && <p className="whitespace-pre-line text-sm leading-relaxed wrap-anywhere">{facility.description}</p>}
          {facility.recommended && <p className="text-sm">Recommended for {facility.recommended}.</p>}
          <FacilityInclusions facility={facility} />
          {facility.note && <p className="text-sm wrap-anywhere text-muted">{facility.note}</p>}
        </div>
      </div>
      <footer data-slot="facility-dialog-footer" className="shrink-0 border-t border-line bg-ivory px-3.5 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-5 @min-[54rem]:px-6">
        {facility.bookable === false ? <p className="text-sm text-muted">This facility is currently unavailable for booking.</p> :
          <Button asChild className="min-h-12 w-full justify-between gap-2 rounded-panel text-sm">
            <Link href={`/sign-in?facility=${encodeURIComponent(facility.id)}`}
              onClick={() => sessionStorage.setItem('reserba-selected-facility', facility.id)}>
              <span className="flex items-center gap-2.5"><CalendarDays size={19} aria-hidden />Book this facility</span>
              <ArrowUpRight size={17} aria-hidden />
            </Link>
          </Button>}
      </footer>
    </DialogContent>
  </Dialog>
}
