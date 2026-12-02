'use client'

import { useState } from 'react'
import Image from 'next/image'
import { ImageIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import type { FacilityImage } from '@/lib/customer/facility-options'

export function FacilityPhoto({ photo, className = '', imageClassName = '', sizes = '300px', hideLabel = false, fit = photo?.fit ?? 'cover', eager = false, dimensions, fetchPriority }: {
  photo: FacilityImage | null
  className?: string
  imageClassName?: string
  sizes?: string
  hideLabel?: boolean
  fit?: 'cover' | 'contain'
  eager?: boolean
  fetchPriority?: 'high' | 'low' | 'auto'
  dimensions?: { width: number; height: number }
}) {
  const [failed,setFailed] = useState('')
  const [loaded,setLoaded] = useState('')
  const waiting = photo && failed !== photo.url && loaded !== photo.url
  const layout = dimensions ? { width: dimensions.width, height: dimensions.height } : { fill: true }
  return <div className={`customer-photo ${className}`} aria-busy={Boolean(waiting)}>
    {photo && failed !== photo.url ? <>
      {waiting && <Skeleton className="pointer-events-none absolute inset-0 rounded-none" />}
      <Image src={photo.url} alt={photo.alt ?? ''} {...layout} sizes={sizes} loading={eager ? 'eager' : 'lazy'} fetchPriority={fetchPriority} unoptimized={!photo.optimize}
        className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} ${imageClassName}${waiting ? ' opacity-0' : ''}`} onLoad={() => setLoaded(photo.url)}
        onError={() => setFailed(photo.url)} />
    </> : <><ImageIcon size={31} aria-hidden="true" /><span className={hideLabel ? 'sr-only' : undefined}>Photo unavailable</span></>}
  </div>
}
