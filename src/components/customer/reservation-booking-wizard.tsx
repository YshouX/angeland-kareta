'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { Banknote, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardCheck, Coins, House, ImagePlus, ReceiptText, Users, Wallet } from 'lucide-react'
import { quoteBooking } from '@/app/customer/(portal)/facilities/book/actions'
import { LoadingImage } from '@/components/shared/loading-image'
import { Skeleton } from '@/components/ui/skeleton'
import { dateLabel } from '@/lib/admin/report-filters'
import { pesos } from '@/lib/customer/balance'
import { bookingPaymentAmount, type BookingQuote } from '@/lib/customer/booking-options'
import { visitTypes, visitWindow, type FacilityImage, type VisitType } from '@/lib/customer/facility-options'
import { decimalAmount, manualReference, proofByteLimit } from '@/lib/customer/payment-options'
import { BookingCalendar } from './booking-calendar'
import { defaultVisitDates, visitDuration, type VisitDates } from '@/lib/customer/facility-availability-options'
import { FacilityPhoto } from './facility-photo'

const steps = [
  { label: 'Visit Details', Icon: CalendarDays },
  { label: 'Review costs', Icon: ReceiptText },
  { label: 'Payment', Icon: Wallet },
  { label: 'Review & Submit', Icon: ClipboardCheck },
]
const field = 'block min-h-11 w-full min-w-0 rounded-field border border-line bg-field px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest'
const choice = 'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line p-3 font-semibold has-checked:border-selected-border has-checked:bg-sage'
const check = 'size-4 shrink-0 accent-forest'
const money = (cents: number | bigint) => pesos(BigInt(cents))

function PaymentSummary({ quote, amount }: { quote: BookingQuote; amount: bigint | null }) {
  return <dl aria-live="polite" className="grid gap-2 rounded-lg bg-sage p-3 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:text-right [&_dd]:font-semibold">
    <div><dt>Total reservation cost</dt><dd>{money(quote.total)}</dd></div>
    <div><dt>{quote.total <= quote.depositCents ? 'Full amount required' : 'Minimum down payment'}</dt><dd>{money(quote.depositCents)}</dd></div>
    <div><dt>Amount you’ve chosen to pay</dt><dd>{amount === null ? '—' : money(amount)}</dd></div>
    <div className="border-t border-line pt-2"><dt>Balance after this payment is confirmed</dt>
      <dd>{amount === null ? '—' : money(BigInt(quote.total) - amount)}</dd></div>
  </dl>
}

export function ReservationBookingWizard({ submissionKey, today, facility, initialType, initialDate, wallet, resort }: {
  submissionKey: string
  today: string
  facility: { id: string; name: string; capacity: string; photo: FacilityImage | null; types: VisitType[] }
  initialType: VisitType | undefined
  initialDate: string
  wallet: { label: string; name: string; account: string } | null
  resort: { name: string; address: string; phone: string }
}) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [type, setType] = useState<VisitType>(initialType && facility.types.includes(initialType) ? initialType : facility.types[0])
  const [range, setRange] = useState<VisitDates>(() => defaultVisitDates(type, initialDate))
  const [available, setAvailable] = useState(false)
  const date = range.from
  const [quote, setQuote] = useState<BookingQuote>()
  const [option, setOption] = useState<'down' | 'full'>('down')
  const [custom, setCustom] = useState('')
  const [method, setMethod] = useState<'cash' | 'wallet'>('cash')
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today)
  const [proof, setProof] = useState<File>()
  const [preview, setPreview] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const inFlight = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const selection = { facility: facility.id, type, date, checkout: range.to }
  const visit = range.to ? visitWindow(type, date, range.to) : null
  const schedule = visitTypes[type]
  const fullRequired = !!quote && quote.total <= quote.depositCents
  const amount = quote ? bookingPaymentAmount(quote, option, custom) : null

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview)
  }, [preview])

  useEffect(() => {
    if (moved.current) heading.current?.focus()
  }, [step])

  function go(next: number) {
    moved.current = true
    setAccepted(false)
    setError('')
    if (next === 0) setAvailable(false)
    setStep(next)
  }

  function upload(file: File | undefined) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size === 0 || file.size > proofByteLimit) {
      setError('Choose a JPG, PNG, or WebP image up to 4 MB.')
      return
    }
    setError('')
    setProof(file)
    setPreview(URL.createObjectURL(file))
  }

  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    setError('')
    if (step === 1) { go(2); return }
    if (step === 2) {
      if (amount === null) { setError('Enter a payment amount between the minimum and the reservation total.'); return }
      if (method === 'wallet' && (!manualReference(reference) || !paidOn || paidOn > today || !proof)) {
        setError('Enter the transfer reference number and transfer date, then upload a receipt or screenshot.'); return
      }
      go(3)
      return
    }
    if (step === 3 && (!accepted || !quote || amount === null)) return
    inFlight.current = true
    startTransition(async () => {
      let submitted = false
      try {
        if (step === 0) {
          if (!visit || !available) return
          const result = await quoteBooking(selection)
          if (!result.quote) { setError(result.error); return }
          const nextQuote = result.quote
          setQuote(nextQuote)
          if (nextQuote.total <= nextQuote.depositCents) setOption('full')
          if (bookingPaymentAmount(nextQuote, 'down', custom) === null) setCustom(decimalAmount(BigInt(nextQuote.depositCents)))
          go(1)
        } else if (quote && amount !== null) {
          const data = new FormData()
          data.set('key', submissionKey)
          data.set('selection', JSON.stringify(selection))
          data.set('quote', quote.token)
          data.set('policy', 'accepted')
          data.set('method', method)
          data.set('paymentOption', option)
          data.set('amount', decimalAmount(amount))
          if (method === 'wallet' && proof) {
            data.set('paidOn', paidOn)
            data.set('reference', reference)
            data.set('proof', proof)
          }
          const response = await fetch('/api/customer/reservations', { method: 'POST', body: data })
          const result: { id?: string; error?: string } = await response.json()
          if (!response.ok || !result.id) { setError(result.error ?? 'The reservation could not be submitted.'); return }
          submitted = true
          router.push('/customer/reservations/' + result.id + '?submitted=1')
          router.refresh()
        }
      } catch {
        setError('The request could not be completed. Try again.')
      } finally {
        if (!submitted) inFlight.current = false
      }
    })
  }

  const StepIcon = steps[step].Icon
  const scheduleRows = visit && <>
    <div className="grid gap-1"><dt className="text-muted">Arrival</dt><dd className="font-semibold">{dateLabel(date)} · {schedule.arrival}</dd></div>
    <div className="grid gap-1"><dt className="text-muted">Departure</dt><dd className="font-semibold">{dateLabel(visit.departure)} · {schedule.departure}</dd></div>
  </>

  return <>
    <nav aria-label="Reservation steps">
      <ol className="flex items-center gap-2 rounded-panel border border-line bg-field px-3 py-3 md:gap-3 md:px-4 lg:gap-4">
        {steps.map(({ label, Icon }, index) => {
          const completed = index < step
          const active = index === step
          const Indicator = completed ? Check : Icon
          return <li key={label} aria-current={active ? 'step' : undefined}
            data-state={completed ? 'completed' : active ? 'active' : 'upcoming'}
            className="flex min-w-0 items-center gap-2 not-last:grow md:gap-3 lg:gap-4">
            <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full border-2 md:size-9 lg:size-10 ${completed
              ? 'border-forest bg-forest text-white'
              : active ? 'border-forest bg-sage text-forest' : 'border-line bg-explore text-muted'}`}>
              <Indicator size={17} />
            </span>
            <span className={`text-sm leading-tight max-md:sr-only ${active ? 'font-bold text-forest' : completed ? 'font-medium text-forest' : 'text-muted'}`}>
              {label}
            </span>
            {completed && <span className="sr-only">Completed</span>}
            {index < steps.length - 1 && <span aria-hidden="true" className={`h-0.5 min-w-2 flex-1 rounded-full ${completed ? 'bg-forest' : 'bg-line'}`} />}
          </li>
        })}
      </ol>
    </nav>
    <section className="customer-panel min-w-0 p-4 sm:p-5" aria-labelledby="booking-step">
      <h2 ref={heading} id="booking-step" tabIndex={-1} className="mb-4 flex items-center gap-2 text-xl! md:text-2xl!">
        <StepIcon size={20} className="shrink-0" aria-hidden />{steps[step].label}
      </h2>
      <form onSubmit={next} noValidate className="grid gap-4" aria-busy={pending}>
        <fieldset disabled={pending} className="grid min-w-0 gap-4">
          {step === 0 && <>
            <section aria-labelledby="booking-facility-name" className="flex items-center gap-3 rounded-panel border border-line bg-field p-2.5 sm:p-3 md:gap-4">
              <FacilityPhoto photo={facility.photo} fit="cover" hideLabel
                className="facility-photo aspect-[4/3] w-[clamp(4.5rem,24vw,7rem)] shrink-0 md:aspect-video md:w-40 lg:w-44"
                sizes="(min-width: 1024px) 176px, (min-width: 768px) 160px, 112px" />
              <div className="min-w-0">
                <h3 id="booking-facility-name" className="flex items-start gap-2 font-bold leading-tight text-forest md:text-lg">
                  <House size={17} className="mt-px shrink-0" aria-hidden /><span className="min-w-0 wrap-anywhere">{facility.name}</span>
                </h3>
                <p className="mt-1 flex items-start gap-2 text-sm text-muted">
                  <Users size={16} className="mt-0.5 shrink-0" aria-hidden /><span>Capacity · {facility.capacity}</span>
                </p>
              </div>
            </section>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">Visit type</legend>
              <div className="grid gap-2 sm:grid-cols-2">{facility.types.map(value => <label key={value} className={choice}>
                <input type="radio" name="visitType" className={check} checked={type === value}
                  onChange={() => { setType(value); setAvailable(false); setRange({ from: '', to: '' }); setError('') }} />{visitTypes[value].label}
              </label>)}</div>
            </fieldset>
            <BookingCalendar key={type} facility={facility} type={type} today={today} range={range}
              onReady={setAvailable} onSelect={next => { setAvailable(false); setError(''); setRange(next) }} />
          </>}

          {step === 1 && quote && visit && <>
            <dl className="grid gap-2 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&_dd]:text-right [&_dd]:font-semibold">
              <div><dt>Facility</dt><dd>{facility.name}</dd></div>
              <div><dt>{schedule.label} rental rate</dt><dd>{money(quote.rate)}{type === 'overnight' ? ' / night' : ''}</dd></div>
              <div><dt>Reservation duration</dt><dd>{visitDuration(type, visit.nights)}</dd></div>
              <div className="border-t border-line pt-2"><dt>Total reservation cost</dt><dd>{money(quote.total)}</dd></div>
              <div><dt>{fullRequired ? 'Full amount required' : 'Minimum down payment'}</dt><dd>{money(quote.depositCents)}</dd></div>
            </dl>
            <p className="rounded-lg bg-sage p-3 text-sm">Pay entrance fees and any extra charges separately at the resort.</p>
          </>}

          {step === 2 && quote && <>
            <fieldset className="grid gap-2">
              <legend className="mb-1 flex items-center gap-2 text-sm font-semibold"><Coins size={17} aria-hidden />Payment amount</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {!fullRequired && <label className={choice}><input type="radio" className={check} name="paymentOption"
                  checked={option === 'down'} onChange={() => { setOption('down'); setError('') }} />Down payment</label>}
                <label className={choice}><input type="radio" className={check} name="paymentOption"
                  checked={option === 'full'} onChange={() => { setOption('full'); setError('') }} />Pay in full</label>
              </div>
              {option === 'down' && <label className="grid max-w-xs gap-1 text-sm font-semibold">Down payment amount
                <span className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted" aria-hidden>₱</span>
                  <input inputMode="decimal" maxLength={13} value={custom} className={field + ' pl-8'} aria-invalid={!!custom && amount === null}
                    aria-describedby="booking-amount-range" onChange={event => { setCustom(event.target.value); setError('') }} />
                </span>
                <span id="booking-amount-range" className="font-normal text-muted">{money(quote.depositCents)} to {money(quote.total)}</span>
              </label>}
              {fullRequired ? <p className="text-sm text-muted">This reservation requires the full rental amount of {money(quote.total)}.</p> :
                <p className="text-sm text-muted">A down payment is the first payment toward your reservation total.</p>}
            </fieldset>
            <PaymentSummary quote={quote} amount={amount} />
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">Payment method</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={choice}><input type="radio" name="paymentMethod" className={check} checked={method === 'cash'}
                  onChange={() => { setMethod('cash'); setError('') }} /><Banknote size={18} aria-hidden />Cash at the Resort</label>
                {wallet && <label className={choice}><input type="radio" name="paymentMethod" className={check} checked={method === 'wallet'}
                  onChange={() => { setMethod('wallet'); setError('') }} /><Wallet size={18} aria-hidden />E-Wallet · {wallet.label}</label>}
              </div>
            </fieldset>
            {method === 'cash' ? <div className="grid gap-1 rounded-lg border border-line p-3 text-sm">
              <p>Pay {amount === null ? 'the amount you chose' : money(amount)} at the resort. Staff will confirm your payment before the resort can approve your reservation.</p>
              <p className="wrap-anywhere text-muted">{resort.name} · {resort.address} · {resort.phone}</p>
            </div> : wallet && <>
              <div className="grid gap-1 rounded-lg border border-line p-3 text-sm">
                <p>Send {amount === null ? 'the amount you chose' : money(amount)} to this {wallet.label} account. Then upload a receipt or screenshot for the resort to review.</p>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 [&>dd]:wrap-anywhere [&>dd]:font-semibold">
                  <dt>Account name</dt><dd>{wallet.name}</dd>
                  <dt>Account number</dt><dd>{wallet.account}</dd>
                </dl>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid min-w-0 gap-1 text-sm font-semibold">Transfer reference number
                  <input value={reference} maxLength={80} required className={field} onChange={event => setReference(event.target.value)} />
                </label>
                <label className="grid min-w-0 gap-1 text-sm font-semibold">Transfer date
                  <input type="date" max={today} value={paidOn} required className={field} onChange={event => setPaidOn(event.target.value)} />
                </label>
              </div>
              {proof && preview && <ProofImage preview={preview} />}
              <div className="flex flex-wrap items-center gap-2">
                <label className="customer-button relative min-h-11! cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-forest">
                  <ImagePlus size={18} aria-hidden />{proof ? 'Replace proof of payment' : 'Upload proof of payment'}
                  <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={event => {
                    upload(event.currentTarget.files?.[0])
                    event.currentTarget.value = ''
                  }} />
                </label>
                {proof && <button type="button" className="customer-button min-h-11!" onClick={() => {
                  setProof(undefined); setPreview(''); setError('')
                }}>Remove proof</button>}
              </div>
              <p className="text-xs text-muted wrap-anywhere">JPG, PNG, or WebP up to 4 MB{proof && ' · ' + proof.name}</p>
            </>}
          </>}

          {step === 3 && quote && <>
            <dl className="grid gap-3 rounded-lg border border-line p-3 text-sm sm:grid-cols-2">
              <div className="grid gap-1"><dt className="text-muted">Facility</dt><dd className="font-semibold wrap-anywhere">{facility.name}</dd></div>
              <div className="grid gap-1"><dt className="text-muted">Visit type</dt><dd className="font-semibold">{schedule.label}</dd></div>
              {scheduleRows}
              <div className="grid gap-1"><dt className="text-muted">Payment method</dt>
                <dd className="font-semibold">{method === 'cash' ? 'Cash at the Resort' : wallet?.label}</dd></div>
            </dl>
            <PaymentSummary quote={quote} amount={amount} />
            {method === 'wallet' && preview && <div className="grid gap-2 text-sm"><p className="font-semibold">Proof of payment</p><ProofImage preview={preview} /></div>}
            <div className="grid gap-2 rounded-lg border border-line p-3 text-sm">
              <h3 className="font-semibold text-forest">Reservation policies</h3>
              <p className="whitespace-pre-wrap wrap-anywhere text-muted">{quote.policy}</p>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" required className={check} checked={accepted}
                onChange={event => setAccepted(event.target.checked)} />I accept the reservation policies.</label>
            </div>
          </>}
        </fieldset>
        {error && <p role="alert" className="rounded-lg border border-line p-3 text-sm text-error">{error}</p>}
        {pending && <div role="status" className="grid gap-2">
          <span className="sr-only">{step === 0 ? 'Checking availability' : 'Submitting reservation'}</span>
          <Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/3" />
        </div>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3">
          {step > 0 && <button type="button" onClick={() => go(step - 1)} disabled={pending} className="customer-button min-h-11!">
            <ChevronLeft size={16} aria-hidden />Back
          </button>}
          <button type="submit" className="customer-button customer-primary ml-auto min-h-11! disabled:opacity-55"
            disabled={pending || (step === 0 && (!visit || !available)) || (step === 3 && !accepted)}>
            {['Continue to review costs', 'Continue to payment', 'Review reservation', 'Submit reservation'][step]}<ChevronRight size={16} aria-hidden />
          </button>
        </div>
      </form>
    </section>
  </>
}

function ProofImage({ preview }: { preview: string }) {
  return <LoadingImage src={preview} alt="Proof of payment preview" fill unoptimized className="object-contain"
    frameClassName="aspect-[8/5] max-h-60 w-full max-w-sm overflow-hidden rounded-lg border border-line bg-explore"
    fallback="Proof image unavailable" />
}
