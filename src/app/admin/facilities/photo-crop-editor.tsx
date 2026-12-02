'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Info, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  adjustCropBox, bound, cropHandles, cropPixels, facilityCropZoom, facilityPhotoAspect, facilityPhotoPixels,
  fullPhotoSelection, initialPhotoSelection, rotatePhotoCrop, rotatedPhotoSize,
  type CropBox, type CropHandle, type FacilityCrop, type PhotoAspect, type PhotoSelection, type PhotoSize,
} from '@/lib/facility-photo-crop'
import './photo-crop-editor.css'

const descriptions: Record<CropHandle, string> = {
  nw: 'top-left corner', n: 'top edge', ne: 'top-right corner', e: 'right edge',
  se: 'bottom-right corner', s: 'bottom edge', sw: 'bottom-left corner', w: 'left edge',
}
const arrows: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
const percentage = (value: number, total: number) => value / total * 100 + '%'
const handleFrom = (target: EventTarget) => target instanceof HTMLElement
  ? target.closest<HTMLButtonElement>('[data-crop-handle]')?.dataset.cropHandle as CropHandle | 'move' | undefined
  : undefined

function cropPosition(box: CropBox, size: PhotoSize) {
  return { left: percentage(box.left, size.width), top: percentage(box.top, size.height),
    width: percentage(box.width, size.width), height: percentage(box.height, size.height) }
}

function photoPosition(original: PhotoSize, box: CropBox, size: PhotoSize, angle: number) {
  return {
    width: percentage(original.width, box.width), height: percentage(original.height, box.height),
    left: percentage(size.width / 2 - box.left, box.width), top: percentage(size.height / 2 - box.top, box.height),
    transform: 'translate(-50%, -50%) rotate(' + angle + 'deg)',
  }
}

export function PhotoCropEditor({ source, savedCrop, crop, setCrop, disabled, onReady, onError, aspect = facilityPhotoAspect }: {
  source: string; savedCrop: FacilityCrop | null; crop: PhotoSelection | null
  setCrop: (crop: PhotoSelection) => void; disabled: boolean
  onReady: (crop: PhotoSelection) => void; onError: (message: string) => void; aspect?: PhotoAspect
}) {
  const help = useId()
  const [original, setOriginal] = useState<PhotoSize | null>(null)
  const [failed, setFailed] = useState(false)
  const [viewportSize, setViewportSize] = useState<PhotoSize | null>(null)
  const [zoom, setZoom] = useState(1)
  const workspace = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const zoomFocus = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; scale: number; crop: PhotoSelection; handle: CropHandle | 'move' } | null>(null)

  const size = original && crop && rotatedPhotoSize(original, crop.rotation)
  const pixels = size && crop && cropPixels(crop.box, size)
  const previewRatio = pixels && pixels.width / pixels.height
  // Leave room around the image for handles on selections that touch its edges.
  const inset = 34
  const scale = size && viewportSize ? zoom * Math.min(
    Math.max(1, viewportSize.width - inset * 2) / size.width, Math.max(1, viewportSize.height - inset * 2) / size.height,
  ) : 0
  const imageWidth = size ? size.width * scale : 0
  const imageHeight = size ? size.height * scale : 0
  const waiting = !crop && !failed
  const enabled = Boolean(size && scale) && !disabled

  useEffect(() => {
    const node = workspace.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setViewportSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const node = workspace.current
    const focus = zoomFocus.current
    if (!node || !focus || !stage.current) return
    const viewport = node.getBoundingClientRect()
    const image = stage.current.getBoundingClientRect()
    node.scrollLeft += image.left - viewport.left + image.width * focus.x - node.clientWidth / 2
    node.scrollTop += image.top - viewport.top + image.height * focus.y - node.clientHeight / 2
    zoomFocus.current = null
  }, [zoom])

  function changeZoom(next: number) {
    if (!size || !crop || next === zoom) return
    zoomFocus.current = { x: (crop.box.left + crop.box.width / 2) / size.width, y: (crop.box.top + crop.box.height / 2) / size.height }
    setZoom(next)
  }

  function adjust(start: PhotoSelection, handle: CropHandle | 'move', dx: number, dy: number) {
    if (!size) return
    const box = adjustCropBox(start.box, size, handle, dx, dy)
    if (crop && box.left === crop.box.left && box.top === crop.box.top && box.width === crop.box.width && box.height === crop.box.height) return
    setCrop({ ...start, box })
  }

  function startMove(event: PointerEvent<HTMLDivElement>) {
    const handle = handleFrom(event.target)
    if (!handle || !enabled || !crop || !size || !event.isPrimary || event.button !== 0) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, crop, handle,
      scale: event.currentTarget.getBoundingClientRect().width / size.width }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const pointer = drag.current
    if (!pointer || pointer.id !== event.pointerId) return
    adjust(pointer.crop, pointer.handle, (event.clientX - pointer.x) / pointer.scale, (event.clientY - pointer.y) / pointer.scale)
  }

  function stopMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const handle = handleFrom(event.target)
    const direction = arrows[event.key]
    if (!handle || !enabled || !crop || !direction) return
    event.preventDefault()
    const step = event.shiftKey ? 10 : 1
    adjust(crop, handle, direction[0] * step, direction[1] * step)
  }

  return <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <div className="grid min-w-0 gap-2">
      <h4 className="text-sm font-bold text-forest">Crop workspace</h4>
      <p id={help} className="text-sm text-muted">Drag the selection or its handles. Use the arrow keys for fine changes and Shift for larger steps.</p>
      <div ref={workspace} role="group" aria-label="Crop workspace" aria-describedby={help} aria-busy={waiting}
        data-landscape={size ? size.width >= size.height : undefined}
        className="photo-crop-workspace relative overflow-auto overscroll-contain rounded-field border border-line bg-explore">
        <div className="grid place-items-center" style={{ width: Math.max(viewportSize?.width ?? 0, imageWidth + inset * 2),
          height: Math.max(viewportSize?.height ?? 0, imageHeight + inset * 2) }}>
          <div ref={stage} className="relative" data-crop-image style={{ width: imageWidth, height: imageHeight }}
            onPointerDown={startMove} onPointerMove={move} onLostPointerCapture={stopMove} onPointerCancel={stopMove} onKeyDown={keyboard}>
            {/* eslint-disable-next-line @next/next/no-img-element -- The source is a local file or a private original. */}
            <img src={source} alt="Photo being cropped" draggable={false} className="pointer-events-none absolute max-w-none select-none"
              style={original && size && crop ? photoPosition(original, { ...size, left: 0, top: 0 }, size, crop.rotation) : { visibility: 'hidden' }}
              onLoad={event => {
                const dimensions = { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight }
                if (!dimensions.width || !dimensions.height || dimensions.width * dimensions.height > facilityPhotoPixels) {
                  setFailed(true)
                  onError('Choose an image up to 25 megapixels.')
                } else {
                  setOriginal(dimensions)
                  onReady(initialPhotoSelection(dimensions, savedCrop, aspect))
                }
              }} onError={() => { setFailed(true); onError('The image could not be opened. Choose a valid JPG, PNG, or WebP.') }} />
            {size && crop && <>
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                <div className="photo-crop-guide absolute" style={cropPosition(crop.box, size)} />
              </div>
              <button type="button" aria-label="Move crop selection" disabled={!enabled} data-crop-handle="move"
                className="photo-crop-move absolute touch-none" style={cropPosition(crop.box, size)} />
              {(Object.keys(cropHandles) as CropHandle[]).map(handle => {
                const [x, y] = cropHandles[handle]
                return <button type="button" key={handle} aria-label={'Resize ' + descriptions[handle]}
                  disabled={!enabled} className={'photo-crop-handle photo-crop-handle-' + handle} data-crop-handle={handle} data-x={x} data-y={y}
                  style={{ left: percentage(crop.box.left + crop.box.width * (1 + x) / 2, size.width),
                    top: percentage(crop.box.top + crop.box.height * (1 + y) / 2, size.height) }} />
              })}
            </>}
          </div>
        </div>
        {waiting && <Skeleton className="pointer-events-none absolute inset-0 rounded-[inherit] bg-line" />}
      </div>
      <div className="flex items-start gap-2 text-sm text-muted">
        <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
        <p><strong className="font-semibold">Recommended aspect ratio: {aspect === 'original' ? 'Original image proportions' : aspect}</strong>
          <span className="block">Other image proportions are supported.</span></p>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Image adjustments">
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!enabled}
          aria-label="Rotate left" title="Rotate left" onClick={() => {
            if (crop && original) setCrop(rotatePhotoCrop(crop, original, -90))
          }}><RotateCcw size={18} /></Button>
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!enabled}
          aria-label="Rotate right" title="Rotate right" onClick={() => {
            if (crop && original) setCrop(rotatePhotoCrop(crop, original, 90))
          }}><RotateCw size={18} /></Button>
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!enabled || zoom === 1}
          aria-label="Zoom out" title="Zoom out" onClick={() => changeZoom(bound(zoom - .25, 1, facilityCropZoom))}><ZoomOut size={18} /></Button>
        <span className="min-w-10 text-center text-sm text-muted tabular-nums" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!enabled || zoom === facilityCropZoom}
          aria-label="Zoom in" title="Zoom in" onClick={() => changeZoom(bound(zoom + .25, 1, facilityCropZoom))}><ZoomIn size={18} /></Button>
        <Button type="button" variant="ghost" className="min-h-11" disabled={!enabled}
          onClick={() => { if (original) setCrop(fullPhotoSelection(original)); setZoom(1) }}><RotateCcw size={16} aria-hidden /> Reset Crop</Button>
      </div>
    </div>
    <div className="grid min-w-0 gap-2 md:sticky md:top-0">
      <h4 className="text-sm font-bold text-forest">Final preview</h4>
      <div aria-busy={waiting} className="relative mx-auto aspect-video w-full overflow-hidden rounded-field bg-white shadow-[0_0_0_1px_var(--color-line)]"
        style={previewRatio ? { aspectRatio: previewRatio, width: 'min(100%, ' + 18 * previewRatio + 'rem)' } : undefined}>
        {original && crop && size && pixels &&
          // eslint-disable-next-line @next/next/no-img-element -- Match the original used in the editor and export.
          <img src={source} alt="Final crop preview" draggable={false} className="pointer-events-none absolute max-w-none"
            style={photoPosition(original, pixels, size, crop.rotation)} />}
        {waiting && <Skeleton className="pointer-events-none absolute inset-0 rounded-[inherit] bg-line" />}
      </div>
    </div>
  </div>
}
