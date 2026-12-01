'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { facilityPhotoFormats, facilityPhotoLimit, type PhotoAspect, type PhotoSelection } from '@/lib/facility-photo-crop'
import { PhotoCropEditor } from './photo-crop-editor'
import type { AdminFacility } from './presentation'

type Photo = AdminFacility['photos'][number]
export type PhotoEditor = { type: 'upload' } | { type: 'replace' | 'crop' | 'description'; photo: Photo }

const labels = {
  upload: { title: 'Upload photo', description: 'Choose a photo and crop it if needed.', action: 'Upload Photo' },
  replace: { title: 'Replace photo', description: 'Choose a new image for this spot in the gallery.', action: 'Replace Photo' },
  crop: { title: 'Adjust crop', description: 'Adjust the selection or restore the full image before saving.', action: 'Save Crop' },
  description: { title: 'Edit description', description: 'Describe the photo for visitors and screen reader users.', action: 'Save Description' },
}

export function PhotoEditorDialog({ editor, endpoint, busy, stale, progress, error, onClose, onRestoreFocus, onSave, aspect, uploadDescription, confirmDiscard = false }: {
  editor: PhotoEditor; endpoint: string; busy: boolean; stale: boolean; progress: number | null; error?: string
  onClose: () => void; onRestoreFocus: () => void; onSave: (operation: string, data: FormData) => void
  aspect?: PhotoAspect; uploadDescription?: string; confirmDiscard?: boolean
}) {
  const photo = 'photo' in editor ? editor.photo : null
  const copy = labels[editor.type]
  const needsFile = editor.type === 'upload' || editor.type === 'replace'
  const [selection, setSelection] = useState<{ file: File; url: string } | null>(null)
  const savedCrop = editor.type === 'crop' ? photo?.crop ?? null : null
  const [initialCrop, setInitialCrop] = useState<PhotoSelection | null>(null)
  const [crop, setCrop] = useState<PhotoSelection | null>(null)
  const [alt, setAlt] = useState(photo?.alt ?? '')
  const [discarding, setDiscarding] = useState(false)
  const [localError, setLocalError] = useState('')
  const [over, setOver] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const source = editor.type === 'crop' ? endpoint + '?source=' + photo?.id : selection?.url
  const message = stale ? 'The gallery changed. Close and reopen this editor.' : localError || (attempted && error)
  const changed = Boolean(selection) || alt !== (photo?.alt ?? '') || crop !== initialCrop
  const canSave = !busy && !stale && (editor.type === 'description' ? !confirmDiscard || changed : crop !== null)

  useEffect(() => () => {
    if (selection) URL.revokeObjectURL(selection.url)
  }, [selection])

  function choose(file: File | undefined) {
    if (!file || busy) return
    setInitialCrop(null)
    setCrop(null)
    setAttempted(false)
    setLocalError('')
    if (!file.size || file.size > facilityPhotoLimit || !Object.hasOwn(facilityPhotoFormats, file.type)) {
      setSelection(null)
      setLocalError(file.size > facilityPhotoLimit ? 'Choose a photo that is 4 MB or smaller.' : 'Choose a valid JPG, PNG, or WebP image.')
      return
    }
    setSelection({ file, url: URL.createObjectURL(file) })
  }

  function requestClose() {
    if (busy) return
    if (confirmDiscard && changed) setDiscarding(true)
    else onClose()
  }

  return <><Dialog open onOpenChange={open => { if (!open) requestClose() }}>
    <DialogContent showCloseButton={false} className={'flex max-h-[min(90dvh,calc(100dvh-2rem))] flex-col gap-4 overflow-hidden border-line bg-field p-4 sm:p-6 motion-reduce:animate-none ' +
      (source ? 'sm:max-w-[min(56rem,calc(100%-2rem))]' : 'sm:max-w-md')}
      onCloseAutoFocus={event => { event.preventDefault(); onRestoreFocus() }}
      onEscapeKeyDown={event => { if (busy) event.preventDefault() }}
      onInteractOutside={event => { if (busy) event.preventDefault() }}>
      <header className="grid shrink-0 gap-2">
        <DialogTitle className="text-xl text-forest">{copy.title}</DialogTitle>
        <DialogDescription className="text-muted">{editor.type === 'upload' && uploadDescription ? uploadDescription : copy.description}</DialogDescription>
      </header>
      <form className="flex min-h-0 flex-col gap-3" onSubmit={event => {
        event.preventDefault()
        if (!canSave) return
        const data = new FormData(event.currentTarget)
        if (photo) data.set('target', photo.id)
        if (selection) data.set('photo', selection.file)
        if (crop) data.set('crop', JSON.stringify(crop))
        setAttempted(true)
        onSave(needsFile ? 'upload' : editor.type, data)
      }}>
        <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-1">
          {needsFile && <>
            <input ref={input} type="file" tabIndex={-1} aria-label="Photo file" className="sr-only"
              accept={Object.keys(facilityPhotoFormats).join(',')} disabled={busy}
              onChange={event => { choose(event.target.files?.[0]); event.target.value = '' }} />
            {!selection ? <button type="button" aria-label="Choose photo file" disabled={busy}
              className={'grid min-h-36 w-full place-content-center justify-items-center gap-2 rounded-panel border border-dashed p-4 text-forest hover:bg-sage ' +
                (over ? 'border-forest bg-sage' : 'border-forest/40 bg-ivory')}
              onClick={() => input.current?.click()}
              onDragOver={event => { event.preventDefault(); setOver(true) }}
              onDragLeave={() => setOver(false)}
              onDrop={event => {
                event.preventDefault()
                setOver(false)
                if (event.dataTransfer.files.length > 1) {
                  setAttempted(false)
                  setLocalError('Choose one photo at a time.')
                } else choose(event.dataTransfer.files[0])
              }}>
              <ImagePlus size={24} aria-hidden="true" />
              <span className="font-bold">Choose a file or drop it here</span>
              <span className="text-sm text-muted">JPG, PNG, or WebP up to 4 MB</span>
            </button> : <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="truncate text-sm text-muted" title={selection.file.name}>{selection.file.name}</span>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => input.current?.click()} className="min-h-11">Change file</Button>
            </div>}
          </>}
          {source && <PhotoCropEditor key={source} source={source} savedCrop={savedCrop} crop={crop}
            setCrop={setCrop} disabled={busy} aspect={aspect} onReady={initial => {
              setInitialCrop(initial)
              setCrop(initial)
            }} onError={message => {
              setCrop(null)
              setLocalError(editor.type === 'crop' ? 'The original image is unavailable. You can replace this photo.' : message)
            }} />}
          {(source || editor.type === 'description') && editor.type !== 'crop' && <label className="grid gap-1 text-sm font-semibold text-forest">
            <span>Photo description <span className="font-normal text-muted">(optional)</span></span>
            <Input name="alt" maxLength={200} value={alt} onChange={event => setAlt(event.target.value)} readOnly={busy} className="min-h-11" />
          </label>}
          {editor.type === 'crop' && <input type="hidden" name="alt" value={photo?.alt ?? ''} />}
        </div>
        <footer className="grid shrink-0 gap-2 border-t border-line pt-3">
          {message && <p role="alert" className="text-sm text-error">{message}</p>}
          {busy && <div className="grid gap-1 text-sm text-forest">
            <p role="status">{progress === null ? 'Saving…' : progress < 100 ? 'Uploading…' : 'Preparing photo…'}</p>
            {progress !== null && <progress aria-label="Upload progress" max={100} value={progress} className="w-full accent-forest" />}
          </div>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button ref={cancelButton} type="button" variant="outline" disabled={busy} onClick={requestClose}><X aria-hidden /> Cancel</Button>
            <Button type="submit" disabled={!canSave}>{copy.action}</Button>
          </div>
        </footer>
      </form>
    </DialogContent>
  </Dialog>
    <AlertDialog open={discarding} onOpenChange={setDiscarding}>
      <AlertDialogContent className="z-[61]" overlayClassName="z-[60]" onCloseAutoFocus={event => {
        event.preventDefault()
        cancelButton.current?.focus()
      }}>
        <AlertDialogTitle>Discard photo edits?</AlertDialogTitle>
        <AlertDialogDescription>The published photo and description will stay as they are.</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel asChild><Button variant="outline">Keep editing</Button></AlertDialogCancel>
          <AlertDialogAction asChild onClick={onClose}><Button>Discard edits</Button></AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
}
