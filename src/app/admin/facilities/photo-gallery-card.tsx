'use client'

import { useRef, type ComponentProps } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, ArrowRight, Crop, Eye, GripVertical, ImageUp, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react'
import { DropdownMenu, Tooltip } from 'radix-ui'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { Button } from '@/components/ui/button'
import type { PhotoEditor } from './photo-editor-dialog'
import type { AdminFacility } from './presentation'

export type GalleryPhoto = AdminFacility['photos'][number]
const frame = 'relative grid aspect-video place-content-center justify-items-center gap-1 overflow-hidden rounded-field bg-sage text-sm text-muted'
const menuItem = 'flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-control px-3 text-sm font-medium outline-none data-highlighted:bg-sage data-disabled:cursor-default data-disabled:opacity-50'

function PhotoControl({ label, children, ...props }: ComponentProps<typeof Button> & { label: string }) {
  return <Tooltip.Root>
    <Tooltip.Trigger asChild>
      <Button type="button" size="icon" variant="ghost" aria-label={label} {...props}>{children}</Button>
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content sideOffset={5} className="z-[60] rounded-control bg-forest px-2 py-1 text-xs text-ivory">
        {label}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
}

export function PhotoCardImage({ photo }: { photo: GalleryPhoto }) {
  return <>
    <FacilityPhoto photo={photo.image} className={frame} sizes="(max-width: 520px) 95vw, 350px" fit="cover" />
    {photo.isCover && <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-control bg-forest px-2 py-1 text-xs font-bold text-ivory">
      <Star size={12} fill="currentColor" aria-hidden="true" /> Cover Photo
    </span>}
  </>
}

export function PhotoGalleryCard({ photo, index, count, locked, reduceMotion, onEdit, onPreview, onCover, onRemove, onMove, sortable = true }: {
  photo: GalleryPhoto; index: number; count: number; locked: boolean; reduceMotion: boolean
  onEdit: (editor: PhotoEditor, trigger: HTMLButtonElement | null) => void
  onPreview: (trigger: HTMLButtonElement | null) => void
  onCover?: () => void; onRemove: (trigger: HTMLButtonElement | null) => void; onMove: (index: number) => void
  sortable?: boolean
}) {
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const opensDialog = useRef(false)
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, isOver } = useSortable({
    id: photo.id, disabled: !sortable || locked || count < 2, transition: reduceMotion ? null : { duration: 180, easing: 'ease-out' },
  })
  const label = photo.alt || 'photo ' + (index + 1)

  return <article ref={setNodeRef} className="relative min-w-0">
    {isOver && !isDragging && <div aria-hidden="true" className="pointer-events-none absolute -inset-1 rounded-panel border-2 border-dashed border-forest bg-sage/65" />}
    <div className={'relative h-full min-w-0 rounded-field bg-field ' + (isDragging ? 'opacity-30' : '')}
      style={{ transform: isDragging ? undefined : CSS.Translate.toString(transform), transition }}>
      <div className="relative">
        <PhotoCardImage photo={photo} />
        {sortable && <PhotoControl label={'Reorder ' + label} ref={setActivatorNodeRef} {...attributes} {...listeners}
          aria-disabled={locked || count < 2}
          className={'absolute right-2 top-2 touch-none bg-field shadow-sm ' + (isDragging ? 'cursor-grabbing' : 'cursor-grab')}>
          <GripVertical size={20} aria-hidden="true" />
        </PhotoControl>}
      </div>
      <div className={`flex min-w-0 items-center gap-1 pt-1 ${onCover ? 'flex-wrap' : 'px-1'}`}>
        {onCover ? <p className="text-xs tabular-nums text-muted">{index + 1} of {count}</p>
          : photo.alt && <p className="line-clamp-2 min-w-0 text-sm leading-tight wrap-anywhere text-ink" title={photo.alt}>{photo.alt}</p>}
        <div className="ml-auto flex shrink-0">
          {onCover && <PhotoControl label={photo.isCover ? 'Current cover photo' : 'Set as cover'} disabled={locked}
            aria-pressed={photo.isCover} onClick={onCover} className={photo.isCover ? 'text-[var(--status-amber-ink)]' : undefined}>
            <Star size={19} fill={photo.isCover ? 'currentColor' : 'none'} aria-hidden="true" />
          </PhotoControl>}
          <PhotoControl label="Edit description" disabled={locked}
            onClick={event => onEdit({ type: 'description', photo }, event.currentTarget)}><Pencil size={18} aria-hidden="true" /></PhotoControl>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <PhotoControl ref={menuTrigger} label="More photo actions" disabled={locked}><MoreHorizontal size={21} aria-hidden="true" /></PhotoControl>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={12}
                className="z-[55] max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-44 overflow-y-auto rounded-panel border border-line bg-field p-1 text-forest shadow-dialog"
                onCloseAutoFocus={event => {
                  if (opensDialog.current) event.preventDefault()
                  opensDialog.current = false
                }}>
                <DropdownMenu.Item className={menuItem} onSelect={() => {
                  opensDialog.current = true
                  onPreview(menuTrigger.current)
                }}><Eye size={17} aria-hidden="true" /> View photo</DropdownMenu.Item>
                <DropdownMenu.Item className={menuItem} onSelect={() => {
                  opensDialog.current = true
                  onEdit({ type: 'crop', photo }, menuTrigger.current)
                }}><Crop size={17} aria-hidden="true" /> Adjust crop</DropdownMenu.Item>
                <DropdownMenu.Item className={menuItem} onSelect={() => {
                  opensDialog.current = true
                  onEdit({ type: 'replace', photo }, menuTrigger.current)
                }}><ImageUp size={17} aria-hidden="true" /> Replace photo</DropdownMenu.Item>
                {sortable && count > 1 && <>
                  <DropdownMenu.Separator className="mx-2 my-1 h-px bg-line" />
                  <DropdownMenu.Item className={menuItem} disabled={index === 0} onSelect={() => onMove(index - 1)}>
                    <ArrowLeft size={17} aria-hidden="true" /> Move earlier
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className={menuItem} disabled={index === count - 1} onSelect={() => onMove(index + 1)}>
                    <ArrowRight size={17} aria-hidden="true" /> Move later
                  </DropdownMenu.Item>
                </>}
                <DropdownMenu.Separator className="mx-2 my-1 h-px bg-line" />
                <DropdownMenu.Item className={menuItem + ' text-error'} onSelect={() => {
                  opensDialog.current = true
                  onRemove(menuTrigger.current)
                }}><Trash2 size={17} aria-hidden="true" /> Remove photo</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>
      {onCover && photo.alt && <p className="line-clamp-2 pb-1 text-xs leading-tight wrap-anywhere text-muted" title={photo.alt}>{photo.alt}</p>}
    </div>
  </article>
}
