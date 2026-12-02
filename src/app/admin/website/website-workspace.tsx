'use client'

import { useActionState, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowUpRight, Badge, Images, LayoutTemplate, LogIn, MapPin, Save } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { AdminNavigationGuard } from '@/components/admin/navigation-guard'
import { adminSectionTab } from '@/components/admin/reservation-navigation'
import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import type { WebsiteGalleries } from '@/lib/admin/website'
import { resortMaps } from '@/data/facilities'
import { photoCropSize } from '@/lib/facility-photo-crop'
import {
  bundledLogo, bundledPark, isMapArea, mapAreas, websiteAspect, websiteFields, websiteNameLimit, websitePhotoLimit, websiteTabs,
  type CopySection, type WebsiteCopy, type WebsiteScope, type WebsiteTab,
} from '@/lib/website-content'
import { ManagedPhotos } from '../facilities/facility-photos'
import { publishCopy } from './actions'

type Draft = { values: WebsiteCopy[CopySection]; revision: string }

const tabs = {
  branding: { label: 'Branding', Icon: Badge }, landing: { label: 'Landing Page', Icon: LayoutTemplate },
  gallery: { label: 'Explore the Park', Icon: Images }, location: { label: 'Location & Map', Icon: MapPin },
  authentication: { label: 'Sign-in/Sign-Up', Icon: LogIn },
} satisfies Record<WebsiteTab, { label: string; Icon: typeof Badge }>

function isTab(value: string | null): value is WebsiteTab {
  return (websiteTabs as readonly (string | null)[]).includes(value)
}

function setTab(tab: WebsiteTab) {
  const url = new URL(window.location.href)
  if (tab === 'branding') url.searchParams.delete('tab')
  else url.searchParams.set('tab', tab)
  window.history.replaceState(null, '', url)
}

export function WebsiteWorkspace({ copy, revisions, galleries }: { copy: WebsiteCopy; revisions: Record<CopySection, string>; galleries: WebsiteGalleries }) {
  const requested = useSearchParams().get('tab')
  const tab = isTab(requested) ? requested : 'branding'
  const section = tab === 'authentication' ? null : tab
  const router = useRouter()
  const guardRef = useContext(AdminNavigationGuard)
  const [result, publish, pending] = useActionState(publishCopy, {})
  const [draft, setDraft] = useState<(Draft & { section: CopySection }) | null>(null)
  const [showFeedback, setShowFeedback] = useState(false)
  const [leaving, setLeaving] = useState<{ tab: WebsiteTab } | { href: string } | null>(null)
  const tabList = useRef<HTMLDivElement>(null)
  const focusOrigin = useRef<Element | null>(null)
  const published = section ? copy[section] : null
  const currentDraft = draft?.section === section ? draft : null
  const value = currentDraft?.values ?? published
  const dirty = !!published && !!value && (published.heading !== value.heading.trim() || published.description !== value.description?.trim())
  const savedFeedback = showFeedback && result.section === section ? result : null

  useEffect(() => {
    if (!dirty && !pending) return
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = '' }
    if (guardRef) guardRef.current = href => {
      if (!pending) {
        focusOrigin.current = document.activeElement
        setLeaving({ href })
      }
      return true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      if (guardRef) guardRef.current = null
      window.removeEventListener('beforeunload', warn)
    }
  }, [guardRef, dirty, pending])

  function cancel() {
    setDraft(null)
    setShowFeedback(false)
  }

  function changeTab(next: string) {
    if (!isTab(next) || next === tab || pending) return
    if (dirty) {
      focusOrigin.current = document.activeElement
      setLeaving({ tab: next })
    } else {
      cancel()
      setTab(next)
    }
  }

  function discard() {
    if (!leaving) return
    cancel()
    if ('tab' in leaving) setTab(leaving.tab)
    else if (leaving.href === '/admin/website') setTab('branding')
    else router.push(leaving.href)
    focusOrigin.current = null
    setLeaving(null)
  }

  function update(field: 'heading' | 'description', text: string) {
    if (!section || !value) return
    setShowFeedback(false)
    setDraft({ section, values: { ...value, [field]: text }, revision: dirty && currentDraft ? currentDraft.revision : revisions[section] })
  }

  const previews = {
    landing: galleries.landing.photos[0]?.image ?? { url: bundledPark, alt: 'Resort grounds' },
    gallery: galleries.gallery.photos[0]?.image ?? null,
    location: galleries.agos.photos[0]?.image ?? { url: `/${resortMaps.agos.src}`, alt: 'Pook Agos map' },
  }

  const mapSize = photoCropSize(galleries.agos.photos[0]?.crop ?? null) ?? resortMaps.agos
  const publishedMap = section === 'location' && !dirty
  const publishedPhoto = !dirty && (section === 'landing' || section === 'gallery')

  function photos(scope: WebsiteScope, heading: string, description?: string) {
    const fallback = scope === 'branding' ? { url: bundledLogo, alt: 'Original resort logo' } :
      scope === 'landing' ? { url: bundledPark, alt: 'Resort grounds' } :
        isMapArea(scope) ? { url: `/${resortMaps[scope].src}`, alt: heading } : undefined
    return <ManagedPhotos key={scope} gallery={galleries[scope]} endpoint={'/api/admin/website/photos/' + scope}
      heading={heading} description={description} limit={websitePhotoLimit[scope]} aspect={websiteAspect(scope)} fallback={fallback}
      removeDescription={websitePhotoLimit[scope] === 1 ? 'The website will use the original resort image for this section.' : 'The photo will be removed from this public gallery.'} />
  }

  return <Tabs.Root value={tab} onValueChange={changeTab} activationMode="manual" className="@container grid w-full min-w-0 gap-4 sm:gap-6">
    <div className="grid min-w-0 gap-2 border-b border-line @min-[62rem]:flex @min-[62rem]:items-center @min-[62rem]:justify-between">
      <Button asChild variant="outline" className="w-fit @min-[62rem]:order-2">
        <Link href="/" target="_blank" rel="noopener noreferrer">View Website <ArrowUpRight size={17} aria-hidden="true" /></Link>
      </Button>
      <Tabs.List ref={tabList} aria-label="Website sections" className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:gap-2">
        {websiteTabs.map(key => {
          const { label, Icon } = tabs[key]
          return <Tabs.Trigger key={key} value={key} disabled={pending} className={adminSectionTab}
            aria-current={key === tab ? 'page' : undefined} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); changeTab(key) }
            }}><Icon size={17} aria-hidden="true" className="shrink-0" />{label}</Tabs.Trigger>
        })}
      </Tabs.List>
    </div>
    {websiteTabs.map(key => <Tabs.Content key={key} value={key} className={key === tab ? 'grid min-w-0 gap-4 sm:gap-5' : undefined}>
      {key === tab && <>
        {section && value && published && <ReservationPanel><form action={publish} aria-busy={pending} onSubmit={event => {
          if (pending || !dirty) event.preventDefault()
          else setShowFeedback(true)
        }}>
          <input type="hidden" name="section" value={section} />
          <input type="hidden" name="revision" value={currentDraft?.revision ?? revisions[section]} />
          <div className={section === 'branding' ? 'p-4 sm:p-6' : 'grid min-w-0 items-start gap-5 p-4 sm:p-6 @min-[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,.85fr)] @min-[48rem]:gap-8'}>
            <fieldset disabled={pending} className="grid min-w-0 max-w-2xl gap-4">
              {section !== 'branding' && <div><h2 className="text-xl font-bold text-forest">{tabs[section].label} copy</h2><p className="admin-secondary">Save changes to publish the text shown in this section.</p></div>}
              <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{websiteFields[section].heading}
                <Input name="heading" required maxLength={section === 'branding' ? websiteNameLimit : 120} value={value.heading} className="min-h-11"
                  aria-describedby={section === 'branding' ? 'website-name-help' : undefined} onChange={event => update('heading', event.target.value)} />
              </label>
              {section === 'branding' ? <p id="website-name-help" className="admin-secondary">Shown on the website, account pages, and navigation. Manage the official resort name in Settings.</p>
                : <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{websiteFields[section].description}
                <textarea name="description" required maxLength={500} rows={4} value={value.description ?? ''}
                  onChange={event => update('description', event.target.value)}
                  className="w-full min-w-0 resize-y rounded-field border border-field-border bg-field px-3 py-2 text-base font-normal shadow-xs md:text-sm" />
              </label>}
              {dirty && section !== 'branding' && <details className="wrap-anywhere text-sm text-muted"><summary className="w-fit cursor-pointer py-2 font-semibold text-forest">Currently published text</summary>
                <p className="font-semibold">{published.heading}</p><p className="whitespace-pre-line">{published.description}</p></details>}
            </fieldset>
            {section !== 'branding' && <div className="@container grid min-w-0 gap-2 rounded-panel border border-line bg-ivory p-3 text-sm sm:p-4" aria-label="Website preview">
              <span className="font-bold text-forest">{dirty ? 'Draft preview' : 'Published preview'}</span>
              <div className={previews[section] ? 'grid min-w-0 gap-3 @min-[27rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[27rem]:items-center' : ''}>
                {previews[section] && <FacilityPhoto photo={previews[section]} fit={publishedPhoto ? 'cover' : section === 'location' ? 'contain' : undefined}
                  dimensions={publishedMap ? mapSize : undefined}
                  imageClassName={publishedMap ? 'block h-auto w-auto max-w-full' : undefined}
                  className={publishedMap ? 'relative w-fit max-w-full overflow-hidden rounded-field bg-sage'
                    : 'relative aspect-video w-full overflow-hidden rounded-field bg-sage'} />}
                <div className="grid min-w-0 gap-1.5">
                  <strong className="wrap-anywhere font-display text-2xl leading-tight text-forest">{value.heading}</strong>
                  <p className="whitespace-pre-line wrap-anywhere text-muted">{value.description}</p>
                </div>
              </div>
            </div>}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-6">
            <Button type="submit" disabled={!dirty || pending} className="grow sm:grow-0"><Save size={17} aria-hidden="true" />{pending ? 'Saving…' : 'Save Changes'}</Button>
            <Button type="button" variant="outline" disabled={!dirty || pending} onClick={cancel} className="grow sm:grow-0">Cancel</Button>
            {savedFeedback?.message && <p role={savedFeedback.saved ? 'status' : 'alert'} className={'w-full text-sm sm:w-auto ' + (savedFeedback.saved ? 'text-forest' : 'text-error')}>{savedFeedback.message}</p>}
          </div>
        </form></ReservationPanel>}
        {key === 'branding' && photos('branding', 'Resort logo', 'Shown in the public website, account access pages, and portal navigation.')}
        {key === 'landing' && photos('landing', 'Hero photograph', 'Shown at the top of the landing page.')}
        {key === 'gallery' && photos('gallery', 'Park photographs', 'The first three photos are featured. The full gallery follows the saved order.')}
        {key === 'location' && <div className="grid min-w-0 gap-4 @min-[37rem]:grid-cols-2 @min-[57rem]:grid-cols-3">
          {mapAreas.map(area => photos(area, resortMaps[area].name, 'On-site area map'))}
        </div>}
        {key === 'authentication' && photos('authentication', 'Account access slideshow', 'Sign In and Sign Up share these photos and their display order.')}
      </>}
    </Tabs.Content>)}
    <AlertDialog open={Boolean(leaving)} onOpenChange={open => { if (!open) setLeaving(null) }}>
      <AlertDialogContent onCloseAutoFocus={event => {
        event.preventDefault()
        const origin = focusOrigin.current
        if (origin instanceof HTMLElement && origin.getClientRects().length) origin.focus()
        else tabList.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
      }}>
        <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
        <AlertDialogDescription>The changes in this section will be lost if you leave.</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel asChild><Button variant="outline">Keep editing</Button></AlertDialogCancel>
          <AlertDialogAction asChild onClick={discard}><Button>Discard changes</Button></AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Tabs.Root>
}
