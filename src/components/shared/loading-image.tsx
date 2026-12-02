'use client'

import Image from 'next/image'
import { useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'

type Props = Omit<ComponentProps<typeof Image>, 'src'> & {
  src: string
  frameClassName?: string
  frameStyle?: CSSProperties
  frameSlot?: string
  fallback?: ReactNode
}

export function LoadingImage(props: Props) {
  return <ImageFrame key={props.src} {...props} />
}

function ImageFrame({ src, alt, fill, frameClassName, frameStyle, frameSlot, className, fallback,
  onLoad, onError, ...imageProps }: Props) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const waiting = state === 'loading'
  const failed = state === 'failed'

  return <div data-slot={frameSlot} data-image-state={state} aria-busy={alt ? waiting : undefined}
    className={cn('relative isolate', frameClassName)} style={frameStyle}>
    {waiting && <Skeleton className="pointer-events-none absolute inset-0 rounded-[inherit] bg-line" />}
    <Image {...imageProps} src={src} alt={alt} fill={fill} aria-hidden={failed || undefined}
      className={cn(!fill && 'relative', className, failed && 'invisible')}
      onLoad={event => {
        if (!event.currentTarget.naturalWidth) return
        setState('ready')
        onLoad?.(event)
      }}
      onError={event => {
        setState('failed')
        onError?.(event)
      }} />
    {failed && fallback && <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 overflow-hidden text-center">
      {fallback}
    </div>}
  </div>
}
