'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { LoadingImage } from '@/components/shared/loading-image'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Expand, MapPin, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { resortMaps } from '@/data/facilities'
import { mapAreas as areas, websiteDefaults, type WebsiteCopy, type WebsiteMedia } from '@/lib/website-content'
import { landingEyebrow, landingHeading, landingPhoto, landingSection, landingShell } from './landing-layout'

const control = 'size-11 rounded-[2px] border border-forest bg-ivory p-2 text-forest hover:bg-lime disabled:cursor-default disabled:opacity-45'

export function ResortMap({ photos, copy }: { photos: WebsiteMedia['maps']; copy: WebsiteCopy['location'] }) {
  const [area, setArea] = useState<(typeof areas)[number]>('agos')
  const [open, setOpen] = useState(false)
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const viewportRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; panX: number; panY: number } | null>(null)
  const map = resortMaps[area]
  const mapSize = photos[area]?.dimensions ?? map
  const mapSrc = photos[area]?.url ?? `/${map.src}`
  const mapAlt = photos[area]?.alt || `Aerial map of ${map.name} with its original labels and legend`

  const mapUnavailable = <p className="text-sm text-muted">Map unavailable</p>

  const clamp = useCallback((x: number, y: number, zoom = scale) => {
    const image = imageRef.current, viewport = viewportRef.current
    if (!image || !viewport || zoom === 1) return { x: 0, y: 0 }
    const maxX = Math.max(0, (image.offsetWidth * zoom - viewport.clientWidth) / 2)
    const maxY = Math.max(0, (image.offsetHeight * zoom - viewport.clientHeight) / 2)
    return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) }
  }, [scale])
  const zoom = useCallback((value: number) => {
    const next = Math.max(1, Math.min(4, Math.round(value * 4) / 4))
    setScale(next); setPan(current => clamp(current.x, current.y, next))
  }, [clamp])
  const move = (x: number, y: number) => setPan(current => clamp(current.x + x, current.y + y))
  const reset = () => { setScale(1); setPan({ x: 0, y: 0 }) }
  useEffect(() => {
    const element = viewportRef.current
    if (!open || !element) return
    const wheel = (event: WheelEvent) => { event.preventDefault(); zoom(scale + (event.deltaY < 0 ? .25 : -.25)) }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [open, zoom, scale])
  useEffect(() => {
    const resize = () => setPan(current => clamp(current.x, current.y))
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [clamp])
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (scale === 1) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || drag.current.id !== event.pointerId) return
    setPan(clamp(drag.current.panX + event.clientX - drag.current.x, drag.current.panY + event.clientY - drag.current.y))
  }
  const pointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  return <>
    <section id="resort-map" aria-labelledby="resort-map-title" className={`${landingSection} bg-explore`}>
      <Tabs value={area} onValueChange={value => setArea(value as typeof area)}
        className={`${landingShell} grid! items-start gap-7 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1fr)] lg:gap-12`}>
        <div>
          <p className={landingEyebrow}>ON-SITE GUIDE</p>
          <h2 id="resort-map-title" className={`my-3 ${landingHeading}`}>
            {copy.heading === websiteDefaults.location.heading ? <>Explore the <em className="text-forest">resort map.</em></> : copy.heading}
          </h2>
          <p className="max-w-md whitespace-pre-line text-sm wrap-anywhere text-muted">{copy.description}</p>
          <TabsList aria-label="Resort map areas" className="mt-4 grid h-auto! w-full max-w-[25rem] grid-cols-3 gap-1.5 bg-transparent p-0 sm:gap-2">
            {areas.map(key => <TabsTrigger key={key} value={key}
              className="min-h-11 gap-1 rounded-control border border-line bg-field px-1.5 text-xs font-semibold whitespace-normal text-forest data-[state=active]:shadow-none sm:gap-2 sm:px-3">
              <MapPin aria-hidden />{resortMaps[key].name}
            </TabsTrigger>)}
          </TabsList>
          <p className="mt-3 max-w-lg text-xs text-muted">These maps show locations inside the park. For the route to Angeland, use Get Directions in the section above.</p>
        </div>
        <TabsContent value={area} className="min-w-0">
          <figure><LoadingImage src={mapSrc} alt={mapAlt} fill unoptimized className="object-contain"
            frameClassName={`${landingPhoto} w-full max-w-[33rem] border border-line`}
            frameStyle={{ aspectRatio: mapSize.width / mapSize.height }} fallback={mapUnavailable} />
            <figcaption className="mt-3 mb-2 text-xs font-bold text-forest">{map.name} · On-site area map</figcaption></figure>
          <Button ref={triggerRef} type="button" onClick={() => { reset(); setOpen(true) }} className="min-h-11">
            <Expand size={16} aria-hidden />View Full Map
          </Button>
        </TabsContent>
      </Tabs>
    </section>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent onCloseAutoFocus={event => { event.preventDefault(); triggerRef.current?.focus() }}
        className="max-h-[94vh] w-[min(1050px,calc(100%-32px))] max-w-none gap-0 overflow-auto rounded-control border-0 bg-ivory p-7 text-ink shadow-dialog sm:max-w-none max-[600px]:max-h-[96vh] max-[600px]:w-[calc(100%-16px)] max-[600px]:p-4">
        <div className="mb-[18px] flex items-end justify-between gap-6 pr-[38px] max-[600px]:block max-[600px]:pr-[35px]"><div><p className="text-[11px] font-bold tracking-[.16em] text-forest">ON-SITE AREA MAP</p><DialogTitle className="mt-[5px] font-display text-[clamp(36px,4vw,52px)] font-normal leading-none max-[600px]:text-[35px]">{map.name}</DialogTitle></div><div aria-label="Map zoom controls" className="flex items-center gap-[6px] max-[600px]:mt-[14px]"><Button variant="outline" size="icon" aria-label="Zoom out" disabled={scale <= 1} onClick={() => zoom(scale - .25)} className={control}><Minus size={17}/></Button><output aria-live="polite" className="min-w-[54px] text-center text-xs font-bold text-forest">{Math.round(scale * 100)}%</output><Button variant="outline" size="icon" aria-label="Zoom in" disabled={scale >= 4} onClick={() => zoom(scale + .25)} className={control}><Plus size={17}/></Button><Button variant="outline" onClick={reset} disabled={scale === 1 && pan.x === 0 && pan.y === 0} className="min-h-11 rounded-[2px] border-forest bg-ivory px-[11px] text-forest hover:bg-lime disabled:opacity-45">Reset</Button></div></div>
        <div ref={viewportRef} tabIndex={0} role="region" aria-label="Zoomable resort area map" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onKeyDown={event => { if (event.key === '+' || event.key === '=') zoom(scale + .25); else if (event.key === '-') zoom(scale - .25); else if (event.key === '0') reset(); else if (scale > 1 && event.key.startsWith('Arrow')) { const delta: Record<string, [number, number]> = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }; move(...delta[event.key]) } else return; event.preventDefault() }} className={`grid h-[min(68vh,720px)] min-h-[320px] touch-none place-items-center overflow-hidden border border-line bg-[#e3e9dc] max-[600px]:h-[64vh] max-[600px]:min-h-[300px] ${scale > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}>
          <LoadingImage ref={imageRef} src={mapSrc} width={mapSize.width} height={mapSize.height} alt={mapAlt} unoptimized draggable={false}
            frameClassName="grid size-full min-h-0 min-w-0 place-items-center" fallback={mapUnavailable} onLoad={() => setPan(current => clamp(current.x, current.y))} className="pointer-events-none block h-auto max-h-full w-auto max-w-full select-none object-contain will-change-transform" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }} />
        </div>
        <div aria-label="Map pan controls" className="mt-[10px] flex items-center gap-[6px]"><span className="mr-[7px] text-xs font-bold text-forest">Pan map</span>{([['left', ArrowLeft, 60, 0], ['up', ArrowUp, 0, 60], ['down', ArrowDown, 0, -60], ['right', ArrowRight, -60, 0]] as const).map(([direction, Icon, x, y]) => <Button key={direction} variant="outline" size="icon" aria-label={`Pan map ${direction}`} disabled={scale <= 1} onClick={() => move(x, y)} className={control}><Icon size={18}/></Button>)}</div>
        <DialogDescription className="mt-[10px] text-xs text-muted">Zoom with the buttons or mouse wheel. Drag to pan, or use the pan buttons and arrow keys when zoomed in.</DialogDescription>
      </DialogContent>
    </Dialog>
  </>
}
