'use client'

import { startTransition, useActionState, useContext, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowUpRight, Building2, CalendarDays, Save, ShieldCheck, Wallet } from 'lucide-react'
import { Tabs } from 'radix-ui'
import { AdminNavigationGuard } from '@/components/admin/navigation-guard'
import { adminSectionTab } from '@/components/admin/reservation-navigation'
import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { settingsFields, settingsSections, type SettingsField, type SettingsResult, type SettingsSnapshot } from '@/lib/admin/settings-fields'
import { visitTypes } from '@/lib/customer/facility-options'
import { updateSettings } from './actions'

const tabs = {
  general: { label: 'General', Icon: Building2 },
  reservations: { label: 'Reservations', Icon: CalendarDays },
  payments: { label: 'Payments', Icon: Wallet },
  account: { label: 'Account & Security', Icon: ShieldCheck },
} as const
type SettingTab = keyof typeof tabs
const isTab = (value: string | null): value is SettingTab => value !== null && Object.hasOwn(tabs, value)
const responsiveColumns = 'grid min-w-0 items-start gap-5 @min-[46rem]:grid-cols-2 @min-[46rem]:gap-8'
const panelPadding = 'grid min-w-0 gap-4 p-4 sm:p-6'
const sectionHeading = 'text-xl leading-tight font-bold text-forest sm:text-[22px]'

type SettingsFormProps = {
  initial: SettingsSnapshot
  account: { name: string; email: string }
  deposit: string
  wallet: { label: string; name: string; account: string } | null
  checkout: boolean
}

export function SettingsForm({ initial, ...readouts }: SettingsFormProps) {
  const [result, dispatch, pending] = useActionState(updateSettings, {})
  const saved = result.saved ?? initial
  return <SettingsEditor key={saved.revision} saved={saved} result={result} dispatch={dispatch} pending={pending} {...readouts} />
}

function selectTab(tab: SettingTab) {
  const url = new URL(window.location.href)
  if (tab === 'general') url.searchParams.delete('tab')
  else url.searchParams.set('tab', tab)
  window.history.replaceState(null, '', url)
}

function SettingsEditor({ saved, result, dispatch, pending, account, deposit, wallet, checkout }: Omit<SettingsFormProps, 'initial'> & {
  saved: SettingsSnapshot; result: SettingsResult; dispatch: (data: FormData) => void; pending: boolean
}) {
  const requestedTab = useSearchParams().get('tab')
  const tab = isTab(requestedTab) ? requestedTab : 'general'
  const section = tab === 'general' || tab === 'reservations' ? tab : null
  const router = useRouter()
  const navigationGuardRef = useContext(AdminNavigationGuard)
  const [draft, setDraft] = useState(saved.values)
  const [review, setReview] = useState(false)
  const [leaving, setLeaving] = useState<{ tab: SettingTab } | { href: string } | null>(null)
  const [showResult, setShowResult] = useState(true)
  const focusBeforeLeave = useRef<Element | null>(null)
  const tabList = useRef<HTMLDivElement>(null)
  const submitted = useRef(false)
  const saveButton = useRef<HTMLButtonElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const changed = section ? settingsSections[section].filter(key => draft[key].trim() !== saved.values[key]) : []
  const dirty = changed.length > 0

  useEffect(() => {
    if (!dirty && !pending) return
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    if (navigationGuardRef) navigationGuardRef.current = href => {
      if (!pending) {
        focusBeforeLeave.current = document.activeElement
        setLeaving({ href })
      }
      return true
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      if (navigationGuardRef) navigationGuardRef.current = null
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [dirty, pending, navigationGuardRef])

  function cancel() {
    setDraft(saved.values)
    setShowResult(false)
  }

  function changeTab(next: string) {
    if (pending || !isTab(next) || next === tab) return
    if (dirty) {
      focusBeforeLeave.current = document.activeElement
      setLeaving({ tab: next })
      return
    }
    cancel()
    selectTab(next)
  }

  function discardChanges() {
    if (!leaving) return
    cancel()
    if ('tab' in leaving) selectTab(leaving.tab)
    else if (leaving.href === '/admin/settings') selectTab('general')
    else router.push(leaving.href)
    focusBeforeLeave.current = null
    setLeaving(null)
  }

  function applyChanges() {
    if (!form.current || submitted.current || pending) return
    submitted.current = true
    setShowResult(true)
    const data = new FormData(form.current)
    startTransition(() => dispatch(data))
  }

  function field(key: SettingsField, type: 'text' | 'email' | 'tel' | 'textarea' = 'text') {
    const { label, maxLength } = settingsFields[key]
    const error = showResult ? result.errors?.[key] : undefined
    const id = `settings-${key}`
    const props = {
      id, name: key, value: draft[key], maxLength, required: key === 'publicName',
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${id}-error` : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setDraft(previous => ({ ...previous, [key]: event.target.value })),
    }
    return <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {type === 'textarea' ? <textarea {...props} rows={key === 'publicAddress' ? 2 : 4}
        className="w-full min-w-0 max-w-3xl resize-y rounded-field border border-field-border bg-field px-3 py-2 text-base shadow-xs md:text-sm" />
        : <Input {...props} type={type} className={`min-h-11 ${key === 'publicName' ? 'max-w-xl' : ''}`} />}
      {error && <p id={`${id}-error`} className="text-sm font-semibold text-destructive">{error}</p>}
    </div>
  }

  function editablePanel() {
    return <ReservationPanel>
      <form ref={form} aria-busy={pending} className="@container" onSubmit={event => {
        event.preventDefault()
        if (!pending && dirty) {
          submitted.current = false
          setReview(true)
        }
      }}>
        <input type="hidden" name="revision" value={saved.revision} />
        <input type="hidden" name="section" value={section ?? ''} />
        <fieldset disabled={pending} className={panelPadding}>
          {section === 'general' ? <>
            <div>
              <h2 className={sectionHeading}>Resort information</h2>
              <p className="admin-secondary mt-1">Shown on the public website. Clear an optional field to hide it there.</p>
            </div>
            <div className={responsiveColumns}>
              <div className="grid min-w-0 gap-4">
                {field('publicName')}
                {field('publicDescription', 'textarea')}
              </div>
              <div className="grid min-w-0 gap-4">
                {field('publicAddress', 'textarea')}
                <div className="grid min-w-0 gap-4 sm:grid-cols-2 @min-[46rem]:grid-cols-1 @min-[62rem]:grid-cols-2">
                  {field('contactPhone', 'tel')}
                  {field('contactEmail', 'email')}
                </div>
              </div>
            </div>
          </> : <>
            <div>
              <h2 className={sectionHeading}>Booking policy</h2>
              <p className="admin-secondary mt-1">The policy text appears under Park Policies and during online booking. When the rental costs less than the standard minimum, the full rental amount is due.</p>
            </div>
            <div className={responsiveColumns}>
              {field('bookingPolicyText', 'textarea')}
              <div className="grid min-w-0 gap-2 rounded-panel border border-line bg-sage/30 p-4 text-sm">
                <h3 className="font-bold text-forest">Online booking requirements</h3>
                <dl className="grid gap-2">
                  <div><dt className="font-semibold">Standard minimum payment</dt><dd className="text-muted">{deposit}</dd></div>
                  {Object.values(visitTypes).map(visit => <div key={visit.label}>
                    <dt className="font-semibold">{visit.label}</dt>
                    <dd className="text-muted">{visit.arrival} to {visit.departure} {visit.nights ? 'the next day' : 'the same day'}</dd>
                  </div>)}
                </dl>
                <p className="text-muted">Visit times are shown in Philippine time.</p>
              </div>
            </div>
          </>}
        </fieldset>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-6">
          <Button ref={saveButton} type="submit" disabled={!dirty || pending} className="grow gap-2 sm:grow-0">
            <Save size={16} aria-hidden="true" /> {pending ? 'Saving…' : 'Save changes'}
          </Button>
          <Button type="button" variant="outline" onClick={cancel} disabled={!dirty || pending} className="grow sm:grow-0">Cancel</Button>
          {showResult && result.message && <p role={result.saved ? 'status' : 'alert'} className="w-full text-sm sm:w-auto sm:pl-2">{result.message}</p>}
          {showResult && result.errors && <p role="alert" className="w-full text-sm text-destructive sm:w-auto sm:pl-2">Check the highlighted fields and try again.</p>}
        </div>
      </form>
    </ReservationPanel>
  }

  return <Tabs.Root value={tab} onValueChange={changeTab} activationMode="manual" className="grid w-full min-w-0 gap-4 sm:gap-6">
    <Tabs.List ref={tabList} aria-label="Settings sections" className="grid grid-cols-2 gap-1 border-b border-line sm:flex sm:gap-2">
      {Object.entries(tabs).map(([value, { label, Icon }]) => <Tabs.Trigger key={value} value={value} disabled={pending}
        aria-current={value === tab ? 'page' : undefined} className={adminSectionTab}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          // Prevent the native button click from reaching the dialog after focus moves.
          event.preventDefault()
          changeTab(value)
        }}>
        <Icon size={17} aria-hidden="true" className="shrink-0" />{label}
      </Tabs.Trigger>)}
    </Tabs.List>
    <Tabs.Content value="general">{section === 'general' && editablePanel()}</Tabs.Content>
    <Tabs.Content value="reservations">{section === 'reservations' && editablePanel()}</Tabs.Content>
    <Tabs.Content value="payments">
      <ReservationPanel><div className={`${panelPadding} @container`}>
        <div>
          <h2 className={sectionHeading}>Payment methods</h2>
          <p className="admin-secondary mt-1">Current payment configuration. Administrators manage transactions from <Link href="/admin/payment-reviews" className="font-semibold text-forest underline underline-offset-2">Payments</Link>.</p>
        </div>
        <div className={responsiveColumns}>
          <dl className="grid gap-3 text-sm">
            <div><dt className="font-semibold">Cash</dt><dd className="text-muted">Accepted for staff to record against a reservation.</dd></div>
            <div><dt className="font-semibold">PayMongo checkout</dt><dd className="text-muted">{checkout ? 'Configured for eligible payments in Customer Payment History.' : 'Unconfigured.'}</dd></div>
          </dl>
          <div className="grid min-w-0 gap-2 text-sm">
            <h3 className="font-bold text-forest">Manual e-wallet payments</h3>
            {wallet ? <>
              <dl className="grid gap-1.5">
                <div><dt className="inline font-semibold">Provider </dt><dd className="inline text-muted">{wallet.label}</dd></div>
                <div><dt className="inline font-semibold">Account name </dt><dd className="inline text-muted wrap-anywhere">{wallet.name}</dd></div>
                <div><dt className="inline font-semibold">Account number </dt><dd className="inline text-muted wrap-anywhere">{wallet.account}</dd></div>
              </dl>
              <p className="text-muted">Customers submit a transaction reference and payment proof for verification.</p>
            </> : <p className="text-muted">Manual e-wallet payments are unconfigured.</p>}
          </div>
        </div>
      </div></ReservationPanel>
    </Tabs.Content>
    <Tabs.Content value="account">
      <ReservationPanel><div className={`${panelPadding} @container`}>
        <h2 className={sectionHeading}>Administrator account</h2>
        <dl className={`${responsiveColumns} text-sm`}>
          <div><dt className="font-semibold">Display name</dt><dd className="text-muted wrap-anywhere">{account.name}</dd></div>
          <div><dt className="font-semibold">Sign-in email</dt><dd className="text-muted wrap-anywhere">{account.email}</dd></div>
        </dl>
        <Link href="/admin/account" className="admin-button min-h-11 w-fit">Account settings <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div></ReservationPanel>
    </Tabs.Content>
    <AlertDialog open={review} onOpenChange={setReview}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={event => { event.preventDefault(); saveButton.current?.focus() }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Publish these changes?</AlertDialogTitle>
          <AlertDialogDescription>These fields will update on the public site.</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {changed.map(key => <li key={key}>{settingsFields[key].label}</li>)}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel asChild><Button variant="outline">Keep editing</Button></AlertDialogCancel>
          <AlertDialogAction asChild onClick={applyChanges}><Button>Publish changes</Button></AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog open={leaving !== null} onOpenChange={open => { if (!open) setLeaving(null) }}>
      <AlertDialogContent onCloseAutoFocus={event => {
        event.preventDefault()
        const target = focusBeforeLeave.current
        if (target instanceof HTMLElement && target.getClientRects().length) target.focus()
        else tabList.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
          <AlertDialogDescription>Your edits in {tabs[tab].label} will be lost if you leave this section.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild><Button variant="outline">Keep editing</Button></AlertDialogCancel>
          <AlertDialogAction asChild onClick={discardChanges}><Button>Discard changes</Button></AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </Tabs.Root>
}
