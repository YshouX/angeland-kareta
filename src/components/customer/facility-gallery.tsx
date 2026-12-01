'use client'

import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { FacilityPhoto } from './facility-photo'
import type { FacilityImage } from '@/lib/customer/facility-options'

export function FacilityGallery({ name, photos }: { name: string; photos: FacilityImage[] }) {
  const gallery = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)

  function move(index: number) {
    const track = gallery.current
    if (!track || index < 0 || index >= photos.length) return
    track.scrollTo({ left: index * track.clientWidth, behavior: 'instant' })
    setCurrent(index)
  }

  const frame = 'facility-photo aspect-video'
  if (photos.length < 2) return <FacilityPhoto photo={photos[0] ? { ...photos[0], alt: photos[0].alt || name } : null}
    className={frame} fit="cover" sizes="(min-width: 1120px) 55vw, 100vw" />

  return <section aria-label={`${name} photo gallery`}>
    <div className="relative">
      <div ref={gallery} tabIndex={0} aria-label="Photos. Use the arrow keys to move between images."
        className="flex snap-x snap-mandatory overflow-x-auto rounded-lg [scrollbar-width:none]"
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          move(current + (event.key === 'ArrowRight' ? 1 : -1))
        }}
        onScroll={event => {
          const track = event.currentTarget
          if (track.clientWidth) setCurrent(Math.round(track.scrollLeft / track.clientWidth))
        }}>
        {photos.map(photo => <div key={photo.url} className="w-full shrink-0 snap-start">
          <FacilityPhoto photo={{ ...photo, alt: photo.alt || name }} className={frame} fit="cover" sizes="(min-width: 1120px) 55vw, 100vw" />
        </div>)}
      </div>
      <button type="button" aria-label="Previous photo" disabled={current <= 0} onClick={() => move(current - 1)}
        className="absolute top-1/2 left-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-[#fffefa] text-forest shadow-sm disabled:opacity-45"><ChevronLeft size={21} aria-hidden /></button>
      <button type="button" aria-label="Next photo" disabled={current >= photos.length - 1} onClick={() => move(current + 1)}
        className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-[#fffefa] text-forest shadow-sm disabled:opacity-45"><ChevronRight size={21} aria-hidden /></button>
    </div>
    <div className="mt-2 flex flex-wrap gap-2" aria-label="Choose a photo">
      {photos.map((photo, index) => <button key={photo.url} type="button" aria-label={`Show photo ${index + 1} of ${photos.length}`}
        aria-current={current === index ? 'true' : undefined} onClick={() => move(index)}
        className="w-[70px] rounded-[10px] border-2 border-transparent aria-[current=true]:border-forest sm:w-[130px]">
        <FacilityPhoto photo={{ ...photo, alt: '' }} className={frame} fit="cover" sizes="130px" />
      </button>)}
    </div>
  </section>
}
