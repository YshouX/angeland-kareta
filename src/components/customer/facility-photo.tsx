'use client'

import { ImageIcon } from 'lucide-react'
import { LoadingImage } from '@/components/shared/loading-image'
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
  const frameClassName = 'customer-photo ' + className
  const unavailable = <><ImageIcon size={31} aria-hidden="true" /><span className={hideLabel ? 'sr-only' : undefined}>Photo unavailable</span></>
  if (!photo) return <div className={frameClassName}>{unavailable}</div>
  const layout = dimensions ? { width: dimensions.width, height: dimensions.height } : { fill: true }
  return <LoadingImage src={photo.url} alt={photo.alt ?? ''} {...layout} sizes={sizes} loading={eager ? 'eager' : 'lazy'}
    fetchPriority={fetchPriority} unoptimized={!photo.optimize} fallback={unavailable} frameClassName={frameClassName}
    style={dimensions ? { aspectRatio: dimensions.width / dimensions.height } : undefined}
    className={(fit === 'contain' ? 'object-contain ' : 'object-cover ') + imageClassName} />
}
