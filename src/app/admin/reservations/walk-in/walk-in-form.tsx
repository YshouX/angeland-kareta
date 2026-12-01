'use client'

import { ArrowRight, Banknote, CalendarDays, Check, CircleCheck, ClipboardCheck, House, Search, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { Skeleton } from '@/components/ui/skeleton'
import type { WalkInCustomerOption } from '@/lib/admin/customers'
import { dateOffset } from '@/lib/admin/report-filters'
import { pesos } from '@/lib/customer/balance'
import { bookingPaymentAmount } from '@/lib/customer/booking-options'
import { facilityCapacityLabel, facilityCategories, visitTypes, type FacilityCategory, type ListedFacility, type VisitType } from '@/lib/customer/facility-options'
import { amountInCents, decimalAmount, manualReference, proofByteLimit } from '@/lib/customer/payment-options'
import type { LocationOption, Profile } from '@/lib/customer/profile'
import { dateTimeText } from '@/lib/customer/reservation-options'
import { checkWalkInAvailability, findWalkInCustomers } from './actions'

const steps = [
  { title: 'Customer Information', label: 'Customer', Icon: UserRound },
  { title: 'Facility and Visit', label: 'Facility & Visit', Icon: CalendarDays },
  { title: 'Charges and Payment', label: 'Payment', Icon: Wallet },
  { title: 'Review and Confirm', label: 'Review', Icon: ClipboardCheck },
]
const labels = {
  firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', suffix: 'Suffix',
  contactNumber: 'Contact number', dateOfBirth: 'Date of birth',
}
const blankProfile: Profile = { firstName: '', middleName: '', lastName: '', suffix: '', contactNumber: '', dateOfBirth: '', originLocation: '' }
const control = 'block min-h-11 w-full min-w-0 rounded-field border border-line bg-field px-3 py-2 text-base font-normal text-ink'
const button = 'admin-button min-h-11!'
const primary = button + ' admin-primary'
const formatCents = (value: number | bigint) => pesos(BigInt(value))
type Quote = NonNullable<Awaited<ReturnType<typeof checkWalkInAvailability>>['quote']>
export type WalkInResult = { href: string; reference: string; status: string }

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 content-start gap-1.5 text-sm font-semibold text-ink">{label}{children}</label>
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="divide-y divide-line rounded-field border border-line bg-field px-3 sm:px-4">
    {rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
      <dt className="text-muted">{label}</dt><dd className="min-w-0 font-semibold wrap-anywhere text-forest tabular-nums">{value}</dd>
    </div>)}
  </dl>
}

function Choice({ label, checked, onChange, icon: Icon }: { label: string; checked: boolean; onChange: () => void; icon: LucideIcon }) {
  return <button type="button" className={button + ' justify-start! border-line! text-left aria-pressed:border-selected-border! aria-pressed:bg-sage!'}
    aria-pressed={checked} onClick={onChange}><Icon size={17} aria-hidden="true" />{label}</button>
}

export function WalkInForm({ facilities, locations, today, submissionKey, canCash, canConfirm, wallet,
  onCancel, onDirty, onSubmitting, onCreated }: {
  facilities: ListedFacility[]; locations: LocationOption[]; today: string; submissionKey: string
  canCash: boolean; canConfirm: boolean; wallet: string | null
  onCancel: () => void; onDirty: () => void; onSubmitting: (pending: boolean) => void; onCreated: (result: WalkInResult) => void
}) {
  const [key] = useState(submissionKey)
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const [searching, search] = useTransition()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<WalkInCustomerOption[] | null>(null)
  const [customer, setCustomer] = useState<WalkInCustomerOption | null>(null)
  const [mode, setMode] = useState<'existing' | 'new'>('existing')
  const [profile, setProfile] = useState(blankProfile)
  const [category, setCategory] = useState<FacilityCategory | ''>('')
  const [facilityId, setFacilityId] = useState('')
  const [visit, setVisit] = useState<VisitType>('day_tour')
  const [date, setDate] = useState(today)
  const [checkout, setCheckout] = useState(dateOffset(today, 1))
  const [pax, setPax] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [method, setMethod] = useState('later')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today)
  const [proof, setProof] = useState<File | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const errorNotice = useRef<HTMLParagraphElement>(null)
  const previousStep = useRef(step)
  const submissionInFlight = useRef(false)
  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus()
    previousStep.current = step
  }, [step])
  useEffect(() => { if (error) errorNotice.current?.focus() }, [error])

  const facility = facilities.find(row => row.id === facilityId)
  const schedule = visitTypes[visit]
  const candidatePayment = amountInCents(amount)
  const verified = method === 'cash' ? candidatePayment ?? BigInt(0) : BigInt(0)
  const total = BigInt(quote?.total ?? 0)
  const name = mode === 'existing' ? customer?.name : [profile.firstName, profile.middleName, profile.lastName, profile.suffix].filter(Boolean).join(' ')
  const contact = mode === 'existing' ? customer?.contact : profile.contactNumber
  const origin = mode === 'existing' ? customer?.origin : locations.find(location => location.id === profile.originLocation)?.label
  const paymentRows: [string, ReactNode][] = quote ? [
    ['Facility rental', quote.nights ? `${formatCents(quote.rate)} × ${quote.nights} ${quote.nights === 1 ? 'night' : 'nights'}` : formatCents(quote.rate)],
    ['Total reservation charges', formatCents(total)], ['Minimum payment to confirm', formatCents(quote.depositCents)],
    ['Cash received', formatCents(verified)], ...(method === 'wallet' ? [['Transfer awaiting verification', formatCents(candidatePayment ?? BigInt(0))] as [string, string]] : []),
    ['Remaining balance', formatCents(verified <= total ? total - verified : total)],
  ] : []

  function findCustomers() {
    const term = query.trim()
    if (term.length < 2 || searching) return
    setError('')
    search(async () => {
      try {
        setResults(await findWalkInCustomers(term))
      } catch {
        setError('Customer search is unavailable. Try again.')
      }
    })
  }

  function changeFacility(id: string) {
    setQuote(null)
    setFacilityId(id)
    const selected = facilities.find(row => row.id === id)
    if (selected && !selected.rates.some(rate => rate.type === visit)) setVisit(selected.rates[0].type)
  }

  function guestField(field: keyof typeof labels, required = false) {
    return <Field key={field} label={labels[field]}>
      <input className={control} value={profile[field]} type={field === 'contactNumber' ? 'tel' : field === 'dateOfBirth' ? 'date' : 'text'}
        max={field === 'dateOfBirth' ? today : undefined} maxLength={field === 'suffix' || field === 'contactNumber' ? 30 : 100}
        required={required} onChange={event => setProfile({ ...profile, [field]: event.target.value })} />
    </Field>
  }

  function visitDetails() {
    const form = new FormData()
    for (const [field, value] of Object.entries({
      facility: facilityId, visit, date, checkout: visit === 'overnight' ? checkout : '', pax,
    })) form.set(field, value)
    return form
  }

  function submission() {
    const form = visitDetails()
    for (const [field, value] of Object.entries({
      ...profile, key, customerMode: mode, customer: customer?.id ?? '', quote: quote?.token ?? '', method, amount, reference, paidOn,
    })) form.set(field, value)
    if (method === 'wallet' && proof) form.set('proof', proof)
    return form
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || submissionInFlight.current) return
    setError('')
    if (step === 0) {
      if (mode === 'existing' && !customer) return setError('Search for and select an existing customer.')
      setStep(1)
    } else if (step === 1) {
      start(async () => {
        try {
          const result = await checkWalkInAvailability(visitDetails())
          if (!result.quote) return setError(result.error ?? 'Availability could not be checked. Try again.')
          if (!quote || quote.total !== result.quote.total) setAmount('')
          setQuote(result.quote)
          setStep(2)
        } catch {
          setError('Availability could not be checked. Try again.')
        }
      })
    } else if (step === 2 && quote) {
      if (method !== 'later' && bookingPaymentAmount(quote, candidatePayment === total ? 'full' : 'down', amount) === null) {
        return setError('Enter an amount at least equal to the minimum payment and no greater than the total.')
      }
      if (method === 'wallet' && (!manualReference(reference) || !proof || proof.size > proofByteLimit)) {
        return setError('Enter a valid transfer reference and attach a JPG, PNG, or WebP image up to 4 MB.')
      }
      setStep(3)
    } else if (step === 3) {
      submissionInFlight.current = true
      onSubmitting(true)
      start(async () => {
        try {
          const response = await fetch('/admin/reservations/walk-in/submit', { method: 'POST', body: submission() })
          const result = await response.json()
          if (!response.ok || !result.href) return setError(result.error ?? 'The reservation could not be created.')
          onCreated(result)
        } catch {
          setError('The response could not be read. Retry to recover the reservation result.')
        } finally {
          submissionInFlight.current = false
          onSubmitting(false)
        }
      })
    }
  }

  const { title, Icon } = steps[step]
  return <form onSubmit={advance} onChangeCapture={onDirty} className="flex min-h-0 min-w-0 flex-1 flex-col" aria-busy={pending}>
    <ol aria-label="Walk-in reservation progress" className="flex shrink-0 items-center gap-2 border-b border-line bg-field px-3 py-2 sm:gap-3 sm:px-5">
      {steps.map(({ label, Icon }, index) => {
        const completed = index < step
        const active = index === step
        const Indicator = completed ? Check : Icon
        return <li key={label} aria-current={active ? 'step' : undefined} data-state={completed ? 'completed' : active ? 'active' : 'upcoming'}
          className="flex min-w-0 items-center gap-2 not-last:grow sm:gap-3">
          <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full border-2 sm:size-9 ${completed
            ? 'border-forest bg-forest text-white'
            : active ? 'border-forest bg-sage text-forest' : 'border-line bg-explore text-muted'}`}>
            <Indicator size={17} />
          </span>
          <span className={`text-sm leading-tight max-sm:sr-only ${active ? 'font-bold text-forest' : completed ? 'font-medium text-forest' : 'text-muted'}`}>{label}</span>
          {completed && <span className="sr-only">Completed</span>}
          {index < steps.length - 1 && <span aria-hidden="true" className={`h-0.5 min-w-2 flex-1 rounded-full ${completed ? 'bg-forest' : 'bg-line'}`} />}
        </li>
      })}
    </ol>
    <div className="walk-in-fields grid min-h-0 min-w-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain p-3 sm:px-5 sm:py-4">
      <h3 ref={heading} tabIndex={-1} className="flex items-center gap-2 text-lg font-bold text-forest"><Icon size={19} aria-hidden="true" />{title}</h3>
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        {step === 0 && <>
          <div role="group" aria-label="Customer type" className="flex flex-wrap gap-2">
            <Choice label="Existing customer" checked={mode === 'existing'} icon={UserRound} onChange={() => { setMode('existing'); setError('') }} />
            <Choice label="New walk-in customer" checked={mode === 'new'} icon={UserRound} onChange={() => { setMode('new'); setError('') }} />
          </div>
          {mode === 'existing' ? <>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-[1_1_12rem]">
                <Field label="Find a customer"><input className={control} type="search" value={query} maxLength={100} placeholder="Name, contact number, or email"
                  onChange={event => { setQuery(event.target.value); setResults(null) }}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); findCustomers() } }} /></Field>
              </div>
              <button type="button" className={button} disabled={searching || query.trim().length < 2} onClick={findCustomers}><Search size={17} aria-hidden="true" />{searching ? 'Searching…' : 'Search'}</button>
            </div>
            {customer && <p className="rounded-field bg-sage p-3 text-sm wrap-anywhere text-forest"><strong>Selected</strong> · {customer.name} · {customer.origin}</p>}
            {searching ? <div role="status" className="grid gap-2"><span className="sr-only">Searching customers</span>
              <Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div> :
              results && (results.length ? <ul className="grid gap-2 sm:grid-cols-2">
                {results.map(row => <li key={row.id} className="min-w-0"><button type="button"
                  className={button + ' grid! w-full gap-0.5! rounded-field px-3 py-2 text-left aria-pressed:bg-sage!'}
                  aria-pressed={customer?.id === row.id} onClick={() => { onDirty(); setCustomer(row); setError('') }}>
                  <strong className="wrap-anywhere">{row.name}</strong><span className="text-xs wrap-anywhere text-muted">{[row.contact, row.origin].filter(Boolean).join(' · ')}</span>
                </button></li>)}
              </ul> : <p role="status" className="text-sm text-muted">No customers found. Try another search or add a new walk-in customer.</p>)}
          </> : <div className="grid gap-3 sm:grid-cols-2">
            {(['firstName', 'lastName', 'contactNumber'] as const).map(field => guestField(field, true))}
            <Field label="Origin location">
              <select className={control} required value={profile.originLocation} onChange={event => setProfile({ ...profile, originLocation: event.target.value })}>
                <option value="">Choose a city or municipality</option>
                {locations.map(location => <option key={location.id} value={location.id}>{location.label}</option>)}
              </select>
            </Field>
            <details className="sm:col-span-2">
              <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-forest">
                <UserRound size={16} aria-hidden="true" />Optional customer details
              </summary>
              <div className="grid gap-3 sm:grid-cols-2">{(['middleName', 'suffix', 'dateOfBirth'] as const).map(field => guestField(field))}</div>
            </details>
          </div>}
        </>}
        {step === 1 && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Facility category"><select className={control} value={category} onChange={event => { setCategory(event.target.value as FacilityCategory | ''); changeFacility('') }}>
              <option value="">All categories</option>
              {Object.entries(facilityCategories).filter(([value]) => facilities.some(row => row.category === value))
                .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></Field>
            <Field label="Facility"><select className={control} required value={facilityId} onChange={event => changeFacility(event.target.value)}>
              <option value="">Select a facility</option>
              {facilities.filter(row => !category || row.category === category).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></Field>
          </div>
          {facility && <div className="flex items-center gap-3 rounded-field border border-line bg-field p-2 sm:gap-4 sm:p-3">
            <FacilityPhoto photo={facility.photos[0] ?? null} className="relative grid aspect-video w-24 shrink-0 place-items-center overflow-hidden rounded-control bg-sage text-forest sm:w-36" sizes="144px" hideLabel />
            <div className="min-w-0 wrap-anywhere"><p className="flex items-center gap-1.5 font-semibold text-forest"><House size={17} className="shrink-0" aria-hidden="true" />{facility.name}</p>
              <p className="text-sm text-muted">{facilityCapacityLabel(facility.minimumCapacity, facility.capacity)}</p>
              <p className="text-sm text-muted">{facility.rates.find(rate => rate.type === visit)?.price ?? 'Rate checked for selected dates'}</p></div>
          </div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Visit type"><select className={control} value={visit} onChange={event => { setVisit(event.target.value as VisitType); setQuote(null) }}>
              {Object.entries(visitTypes).filter(([type]) => !facility || facility.rates.some(rate => rate.type === type))
                .map(([type, item]) => <option key={type} value={type}>{item.label}</option>)}
            </select></Field>
            <Field label="Actual Pax"><input type="number" className={control} min={facility?.minimumCapacity ?? 1} max={facility?.capacity ?? undefined}
              required step={1} value={pax} onChange={event => { setPax(event.target.value); setQuote(null) }} /></Field>
            <Field label={`Arrival date · ${schedule.arrival}`}><input type="date" className={control} required min={today} value={date}
              onChange={event => { const value = event.target.value; setDate(value); if (value && checkout <= value) setCheckout(dateOffset(value, 1)); setQuote(null) }} /></Field>
            <Field label={`Departure date · ${schedule.departure}`}><input type="date" className={control} required
              readOnly={visit === 'day_tour'} min={visit === 'overnight' && date ? dateOffset(date, 1) : date}
              value={visit === 'overnight' ? checkout : date} onChange={event => { setCheckout(event.target.value); setQuote(null) }} /></Field>
          </div>
          <p className="text-sm text-muted">Visit hours follow the resort schedule in Philippine time. Availability is checked before continuing.</p>
        </>}
        {step === 2 && quote && <>
          <p className="flex items-center gap-2 rounded-field bg-sage p-3 text-sm font-semibold text-forest"><CircleCheck size={18} aria-hidden="true" />Available for the selected visit</p>
          <Field label="Payment option"><select className={control} value={method} onChange={event => { setMethod(event.target.value); setAmount('') }}>
            <option value="later">No payment received</option>
            {canCash && <option value="cash">Cash received</option>}
            {wallet && <option value="wallet">{wallet} transfer proof</option>}
          </select></Field>
          {method !== 'later' && <div className="grid gap-3 sm:grid-cols-2">
            <Field label={method === 'cash' ? 'Actual cash received (₱)' : 'Transfer amount (₱)'}>
              <input className={control} inputMode="decimal" required value={amount} onChange={event => setAmount(event.target.value)} />
            </Field>
            <button type="button" className={button + ' self-end'} onClick={() => setAmount(decimalAmount(total))}><Banknote size={17} aria-hidden="true" />Use full amount</button>
            {method === 'wallet' && <>
              <Field label="Transfer reference"><input className={control} required maxLength={79} value={reference} onChange={event => setReference(event.target.value)} /></Field>
              <Field label="Payment date"><input className={control} type="date" required max={today} value={paidOn} onChange={event => setPaidOn(event.target.value)} /></Field>
              <Field label="Proof of payment"><input className={control} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setProof(event.target.files?.[0] ?? null)} />
                {proof && <span className="text-xs wrap-anywhere text-muted">{proof.name}</span>}</Field>
            </>}
          </div>}
          <Facts rows={paymentRows} />
          <p className="text-sm text-muted">Entrance fees and other resort charges are collected separately. Only verified payments reduce the remaining balance.</p>
        </>}
        {step === 3 && quote && <>
          <Facts rows={[
            ['Customer', name || 'Unavailable'], ['Contact', contact || 'Unrecorded'], ['Origin', origin || 'Unrecorded'],
            ['Facility', facility?.name || 'Unavailable'], ['Visit type', schedule.label],
            ['Arrival', dateTimeText(new Date(quote.start))], ['Departure', dateTimeText(new Date(quote.end))],
            ['Pax', pax], ['Reservation source', 'Walk-in'],
            ['Payment option', method === 'cash' ? 'Cash received' : method === 'wallet' ? wallet + ' · Awaiting verification' : 'No payment received'],
          ]} />
          <Facts rows={paymentRows} />
          <p className="text-sm text-muted">{canConfirm && method === 'cash'
            ? 'Verified cash meets the minimum. Creating this reservation will confirm the booking.'
            : 'Creating this reservation will leave it pending approval.'}</p>
        </>}
      </fieldset>
      {error && <p ref={errorNotice} tabIndex={-1} role="alert" className="rounded-field bg-red-50 p-3 text-sm wrap-anywhere text-red-800">{error}</p>}
    </div>
    <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-ivory p-3 sm:px-5">
      <button type="button" className={button} disabled={step === 3 && pending} onClick={onCancel}>Cancel</button>
      {step > 0 && <button type="button" className={button} disabled={pending} onClick={() => { setError(''); setStep(step - 1) }}>Back</button>}
      <button type="submit" disabled={pending} className={primary}>
        {step === 3 ? pending ? 'Creating reservation…' : 'Create Reservation' : pending ? 'Checking availability…' : 'Continue'}
        {step === 3 ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
      </button>
    </div>
  </form>
}
