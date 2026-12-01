'use client'

import { useId, useRef, useState, useSyncExternalStore, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useSensor, useSensors,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Check, ImageIcon, ImagePlus, Undo2 } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PhotoEditorDialog, type PhotoEditor } from './photo-editor-dialog'
import { PhotoCardImage, PhotoGalleryCard, type GalleryPhoto } from './photo-gallery-card'
import type { AdminFacility } from './presentation'
import type { PhotoAspect } from '@/lib/facility-photo-crop'
import type { FacilityImage } from '@/lib/customer/facility-options'
import { FacilityPhoto } from '@/components/customer/facility-photo'

const reducedMotion = '(prefers-reduced-motion: reduce)'
const subscribeToMotion = (listener: () => void) => {
  const media = window.matchMedia(reducedMotion)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

function postPhotoChange(endpoint: string, data: FormData, onProgress: ((percent: number) => void) | undefined) {
  return new Promise<{ saved?: boolean; error?: string; conflict?: boolean }>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', endpoint)
    request.responseType = 'json'
    request.timeout = 60_000
    if (onProgress) request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100))
    }
    request.onload = () => {
      const response = request.response
      if (request.status === 200 && response?.saved === true) resolve({ saved: true })
      else resolve({
        error: typeof response?.error === 'string' ? response.error :
          request.status === 413 ? 'The upload request is too large. Choose one photo up to 4 MB.' :
            request.status >= 500 ? 'The photo service is temporarily unavailable. Try again shortly.' : undefined,
        conflict: request.status === 409,
      })
    }
    request.onerror = request.ontimeout = () => reject(new Error('Photo request failed'))
    request.send(data)
  })
}

export function FacilityPhotos({ facility }: { facility: AdminFacility }) {
  return <ManagedPhotos gallery={facility} endpoint={'/api/admin/facilities/' + facility.id + '/photos'} cover
    heading="Photographs" limit={24} removeDescription="The photo will disappear from the public and Customer galleries." />
}

export function ManagedPhotos({ gallery, endpoint, heading, description, limit, cover = false, aspect, removeDescription, fallback }: {
  gallery: { revision: string; photos: GalleryPhoto[] }; endpoint: string; heading: string; description?: string
  limit: number; cover?: boolean; aspect?: PhotoAspect; removeDescription: string; fallback?: FacilityImage
}) {
  const router = useRouter()
  const dndId = useId()
  const [refreshing, refresh] = useTransition()
  const [editor, setEditor] = useState<PhotoEditor | null>(null)
  const [preview, setPreview] = useState<GalleryPhoto | null>(null)
  const [remove, setRemove] = useState<GalleryPhoto | null>(null)
  const [draft, setDraft] = useState<{ revision: string; photos: GalleryPhoto[] } | null>(null)
  const [undo, setUndo] = useState<string[] | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [pending, setPending] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<{ error?: string; success?: string }>({})
  const [dialogRevision, setDialogRevision] = useState('')
  const busy = useRef(false)
  const dialogTrigger = useRef<HTMLButtonElement | null>(null)
  const uploadTrigger = useRef<HTMLButtonElement>(null)
  const photos = draft?.revision === gallery.revision ? draft.photos : gallery.photos
  const activePhoto = photos.find(photo => photo.id === active)
  const locked = Boolean(pending) || refreshing
  const singleton = limit === 1
  const coverPhoto = singleton ? photos[0] : undefined
  const reduceMotion = useSyncExternalStore(subscribeToMotion, () => window.matchMedia(reducedMotion).matches, () => false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: 'auto' }),
  )

  function restoreFocus() {
    const trigger = dialogTrigger.current
    if (trigger?.isConnected && !trigger.disabled) trigger.focus()
    else uploadTrigger.current?.focus()
  }

  function openEditor(next: PhotoEditor, trigger: HTMLButtonElement | null) {
    if (locked || active) return
    dialogTrigger.current = trigger
    setDialogRevision(gallery.revision)
    setFeedback({})
    setEditor(next)
  }

  async function save(operation: string, data: FormData, success: string, reordered?: GalleryPhoto[], offerUndo = false) {
    if (busy.current || locked) return false
    busy.current = true
    setPending(operation)
    setProgress(operation === 'upload' ? 0 : null)
    setFeedback({})
    if (reordered) setDraft({ revision: gallery.revision, photos: reordered })
    try {
      data.set('operation', operation)
      data.set('revision', editor || remove ? dialogRevision : gallery.revision)
      const response = await postPhotoChange(endpoint, data, operation === 'upload' ? setProgress : undefined)
      if (!response.saved) {
        setDraft(null)
        setFeedback({ error: response.error ?? 'The photo change could not be saved. Check your session and try again.' })
        if (response.conflict) {
          setUndo(null)
          refresh(() => router.refresh())
        }
        return false
      }
      setUndo(offerUndo ? photos.map(photo => photo.id) : null)
      setFeedback({ success })
      refresh(() => router.refresh())
      return true
    } catch {
      setDraft(null)
      setFeedback({ error: 'The photo change could not be saved. Check your connection and try again.' })
      return false
    } finally {
      busy.current = false
      setPending('')
      setProgress(null)
    }
  }

  function reorder(next: GalleryPhoto[], offerUndo: boolean) {
    const data = new FormData()
    next.forEach(photo => data.append('ids', photo.id))
    void save('reorder', data, 'Saved', next, offerUndo)
  }

  function move(id: string, to: number) {
    const from = photos.findIndex(photo => photo.id === id)
    if (from >= 0 && to >= 0 && to < photos.length && to !== from) reorder(arrayMove(photos, from, to), true)
  }

  return <section className="admin-card grid min-w-0 gap-4 p-4 sm:p-5" aria-labelledby={dndId + '-photos'}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 id={dndId + '-photos'} className="text-lg font-bold text-forest">{heading}</h3>
        {description && <p className="admin-secondary">{description}</p>}</div>
      <Button ref={uploadTrigger} type="button" variant="outline" aria-disabled={locked || Boolean(active) || (!singleton && photos.length >= limit)}
        onClick={event => {
          if (coverPhoto) openEditor({ type: 'replace', photo: coverPhoto }, event.currentTarget)
          else if (photos.length < limit) openEditor({ type: 'upload' }, event.currentTarget)
        }} className="gap-2 aria-disabled:opacity-50">
        <ImagePlus size={18} aria-hidden="true" /> {coverPhoto ? 'Replace photo' : 'Upload Photo'}
      </Button>
    </header>
    {photos.length === 0 ? fallback ? <div className="grid max-w-lg gap-2 text-sm text-muted">
      <FacilityPhoto photo={fallback} fit={aspect === 'original' ? 'contain' : 'cover'} className="relative aspect-video overflow-hidden rounded-field bg-sage" />
      <p>Original image in use</p>
    </div> : <div className="flex min-h-24 items-center justify-center gap-2 rounded-field bg-sage/50 px-4 text-sm text-muted">
      <ImageIcon size={20} aria-hidden="true" /> No photos yet
    </div> : <Tooltip.Provider delayDuration={350}>
      <DndContext id={dndId} sensors={sensors} collisionDetection={args => args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)}
        accessibility={{
          screenReaderInstructions: { draggable: 'Press Space to pick up a photo. Use the arrow keys to move it, then press Space to drop it or Escape to cancel.' },
          announcements: {
            onDragStart: ({ active }) => 'Picked up photo ' + (photos.findIndex(photo => photo.id === active.id) + 1) + ' of ' + photos.length + '.',
            onDragOver: ({ active, over }) => {
              if (over?.id === active.id) return
              return over ? 'Position ' + (photos.findIndex(photo => photo.id === over.id) + 1) + ' of ' + photos.length + '.' : 'Outside the gallery.'
            },
            onDragEnd: ({ active, over }) => over && active.id !== over.id ? 'Photo dropped.' : 'Photo order unchanged.',
            onDragCancel: () => 'Reordering canceled.',
          },
        }}
        onDragStart={event => setActive(String(event.active.id))}
        onDragCancel={() => setActive(null)}
        onDragEnd={({ active, over }) => {
          setActive(null)
          if (over) move(String(active.id), photos.findIndex(photo => photo.id === over.id))
        }}>
        <SortableContext items={photos.map(photo => photo.id)} strategy={rectSortingStrategy}>
          <div className={singleton ? 'grid max-w-lg' : 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] items-stretch gap-x-4 gap-y-3'}>
            {photos.map((photo, index) => <PhotoGalleryCard key={photo.id} photo={photo} index={index} count={photos.length}
              locked={locked} reduceMotion={reduceMotion} onEdit={openEditor} sortable={!singleton}
              onPreview={trigger => {
                dialogTrigger.current = trigger
                setPreview(photo)
              }}
              onCover={cover ? () => {
                if (photo.isCover || active) return
                const data = new FormData()
                data.set('target', photo.id)
                void save('cover', data, 'Cover photo updated.')
              } : undefined}
              onRemove={trigger => {
                if (locked || active) return
                dialogTrigger.current = trigger
                setDialogRevision(gallery.revision)
                setFeedback({})
                setRemove(photo)
              }}
              onMove={to => move(photo.id, to)} />)}
          </div>
        </SortableContext>
        <DragOverlay zIndex={45} dropAnimation={reduceMotion ? null : { duration: 180, easing: 'ease-out' }}>
          {activePhoto && <div aria-hidden="true" className="h-full cursor-grabbing rounded-field bg-field shadow-lg ring-2 ring-forest/60">
            <div className="relative"><PhotoCardImage photo={activePhoto} /></div>
            <div className="flex h-12 items-center px-1 text-sm text-ink">
              {activePhoto.alt && <span className="truncate">{activePhoto.alt}</span>}
            </div>
          </div>}
        </DragOverlay>
      </DndContext>
    </Tooltip.Provider>}
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 empty:hidden">
      {!editor && !remove && Boolean(pending || feedback.success) && <p role="status" className="flex items-center gap-1 text-sm text-forest">
        {!pending && <Check size={15} aria-hidden="true" />}{pending ? 'Saving…' : feedback.success}
      </p>}
      {!editor && !remove && feedback.error && <p role="alert" className="text-sm text-error">{feedback.error}</p>}
      {undo && !locked && !active && <Button type="button" variant="ghost" size="sm" className="min-h-11"
        onClick={() => reorder(photos.toSorted((a, b) => undo.indexOf(a.id) - undo.indexOf(b.id)), false)}>
        <Undo2 size={16} aria-hidden="true" /> Undo
      </Button>}
      {!singleton && photos.length === limit && <p className="text-sm text-muted">Gallery limit reached ({limit} photos).</p>}
    </div>
    <Dialog open={preview !== null} onOpenChange={open => { if (!open) setPreview(null) }}>
      {preview && <DialogContent className="gap-3 bg-field p-4 motion-reduce:animate-none sm:max-w-[min(56rem,calc(100%-2rem))] sm:p-6"
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
        <div className="grid min-w-0 gap-1 pe-11">
          <DialogTitle className="text-forest">Photo preview</DialogTitle>
          <DialogDescription className={preview.alt ? 'wrap-anywhere text-muted' : 'sr-only'}>
            {preview.alt || 'Full saved photograph.'}
          </DialogDescription>
        </div>
        <FacilityPhoto photo={preview.image} fit="contain" eager sizes="(max-width: 56rem) 90vw, 56rem"
          className="relative grid h-[min(64dvh,44rem)] place-content-center justify-items-center gap-2 overflow-hidden rounded-field bg-sage text-sm text-muted" />
      </DialogContent>}
    </Dialog>
    {editor && <PhotoEditorDialog editor={editor} endpoint={endpoint} busy={Boolean(pending)} progress={progress}
      stale={dialogRevision !== gallery.revision} aspect={aspect} confirmDiscard={!cover}
      uploadDescription={cover ? undefined : 'Choose a photo and preview how it will appear on the website.'}
      error={feedback.error} onClose={() => { setEditor(null); setFeedback({}) }} onRestoreFocus={restoreFocus}
      onSave={async (operation, data) => {
        const success = { upload: 'Photo uploaded.', replace: 'Photo replaced.', crop: 'Crop saved.', description: 'Description saved.' }
        if (await save(operation, data, success[editor.type])) setEditor(null)
      }} />}
    <AlertDialog open={Boolean(remove)} onOpenChange={open => { if (!open && !pending) { setRemove(null); setFeedback({}) } }}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto motion-reduce:animate-none"
        onCloseAutoFocus={event => { event.preventDefault(); restoreFocus() }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove this photo?</AlertDialogTitle>
          <AlertDialogDescription>{removeDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {remove && feedback.error && <p role="alert" className="text-sm text-error">
          {dialogRevision === gallery.revision ? feedback.error : 'The gallery changed. Close this confirmation and try again.'}
        </p>}
        <AlertDialogFooter>
          <AlertDialogCancel asChild><Button variant="outline" disabled={Boolean(pending)}>Keep Photo</Button></AlertDialogCancel>
          <AlertDialogAction asChild onClick={async event => {
            event.preventDefault()
            if (!remove) return
            const data = new FormData()
            data.set('target', remove.id)
            if (await save('remove', data, 'Photo removed.')) {
              dialogTrigger.current = uploadTrigger.current
              setRemove(null)
            }
          }}><Button variant="destructive" disabled={locked || dialogRevision !== gallery.revision}>
            {pending ? 'Removing…' : 'Remove Photo'}
          </Button></AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>
}
