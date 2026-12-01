'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { EmailCode, type EmailCodeActions } from './email-code'
import type { LocationOption } from '@/lib/customer/profile'

type Field = 'firstName' | 'middleName' | 'lastName' | 'suffix' | 'email' | 'contactNumber' | 'dateOfBirth' | 'originLocation' | 'password' | 'confirmPassword'
type Values = Record<Field, string>

const initialValues: Values = { firstName: '', middleName: '', lastName: '', suffix: '', email: '', contactNumber: '', dateOfBirth: '', originLocation: '', password: '', confirmPassword: '' }
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const fieldClass = 'h-[52px] rounded-field border-field-border bg-field px-[14px] text-[15px] shadow-none'

const suggestedLocations = [
  'Doña Remedios Trinidad, Bulacan', 'San Jose del Monte City, Bulacan', 'Malolos City, Bulacan',
  'Meycauayan City, Bulacan', 'Baliwag City, Bulacan', 'Santa Maria, Bulacan',
  'Norzagaray, Bulacan', 'Angat, Bulacan', 'Plaridel, Bulacan', 'Marilao, Bulacan',
]

function FormField({ id, label, required = false, type = 'text', autoComplete, value, onChange, error, children }: {
  id: Field; label: string; required?: boolean; type?: string; autoComplete?: string; value: string;
  onChange: (value: string) => void; error?: string; children?: ReactNode
}) {
  const fieldId = `signup-${id}`
  return <div className="mb-[17px] min-w-0">
    <label htmlFor={fieldId} className="mb-2 block text-[13px] font-bold text-ink">{label}{required && <span className="ml-1 text-error" aria-label="required">*</span>}</label>
    <div className="relative">
      <Input id={fieldId} name={id} type={type} autoComplete={autoComplete} value={value} onChange={event => onChange(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : undefined} list={id === 'originLocation' ? 'origin-location-options' : undefined} placeholder={id === 'originLocation' ? 'City or municipality' : undefined} className={`${fieldClass} ${children ? 'pr-[112px]' : ''}`} />
      {children}
    </div>
    {error && <p id={`${fieldId}-error`} className="mt-1 text-xs leading-[1.4] text-error">{error}</p>}
  </div>
}

export type CustomerRegistration = {
  locations: LocationOption[]
  codes?: EmailCodeActions
  register: (input: Record<string,string>) => Promise<string | null>
  profileEmail?: string
  profileNames?: Pick<Values, 'firstName' | 'lastName'>
}

export default function CustomerSignUpForm({ signInHref, googleIcon, onVerifyEmail, onGoogleRegistration, customer }: {
  signInHref: string; googleIcon: ReactNode;
  onVerifyEmail?: (email: string) => Promise<boolean>;
  onGoogleRegistration?: () => Promise<void> | void;
  customer?: CustomerRegistration
}) {
  const [values, setValues] = useState<Values>(() => ({ ...initialValues, ...customer?.profileNames }))
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [verifiedEmail, setVerifiedEmail] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [status, setStatus] = useState('')
  const [googleStatus, setGoogleStatus] = useState('')
  const [startingGoogle, setStartingGoogle] = useState(false)
  const [codeRequest,setCodeRequest] = useState<{ email:string; message:string }>()
  const [submitting,setSubmitting] = useState(false)
  const profile = !!customer?.profileEmail
  const verified = Boolean(verifiedEmail) && verifiedEmail === values.email.trim().toLowerCase()
  const change = (field: Field, value: string) => {
    setValues(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
    if (field === 'email') { setVerifiedEmail(''); setCodeRequest(undefined) }
    setStatus('')
  }
  const verify = async () => {
    const email = values.email.trim().toLowerCase()
    if (!emailPattern.test(email)) { setErrors(current => ({ ...current, email: 'Enter a valid email address.' })); document.getElementById('signup-email')?.focus(); return }
    if (!onVerifyEmail && !customer?.codes) { setStatus('Email verification is not connected yet.'); return }
    setVerifying(true); setStatus('')
    try {
      if (customer?.codes) {
        const result = await customer.codes.send('registration',email)
        if (result.error) setStatus(result.error)
        else setCodeRequest({ email, message:result.message ?? '' })
      }
      else if (await onVerifyEmail?.(email)) { setVerifiedEmail(email); setErrors(current => ({ ...current, email: undefined })) }
      else setStatus('We could not verify this email address. Please try again.')
    } catch { setStatus('Email verification is unavailable. Please try again later.') }
    finally { setVerifying(false) }
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: Partial<Record<Field, string>> = {}
    if (!values.firstName.trim()) next.firstName = 'Enter your first name.'
    if (!values.lastName.trim()) next.lastName = 'Enter your last name.'
    if (!profile) {
      if (!values.email.trim()) next.email = 'Enter your email address.'
      else if (!emailPattern.test(values.email.trim())) next.email = 'Enter a valid email address.'
      else if (!verified) next.email = 'Verify your email address.'
    }
    if (!values.contactNumber.trim()) next.contactNumber = 'Enter your contact number.'
    if (!values.dateOfBirth) next.dateOfBirth = 'Enter your date of birth.'
    else if (values.dateOfBirth > new Date().toISOString().slice(0, 10)) next.dateOfBirth = 'Enter a valid date of birth.'
    if (!values.originLocation.trim()) next.originLocation = 'Enter your city or municipality.'
    if (!profile) {
      if (!values.password) next.password = 'Enter your password.'
      else if (values.password.length < 8) next.password = 'Use at least 8 characters.'
      if (!values.confirmPassword) next.confirmPassword = 'Confirm your password.'
      else if (values.confirmPassword !== values.password) next.confirmPassword = 'Passwords do not match.'
    }
    setErrors(next)
    const first = (Object.keys(initialValues) as Field[]).find(field => next[field])
    if (first) { document.getElementById(`signup-${first}`)?.focus(); return }
    if (!customer) { setStatus('Customer registration is not connected yet. No account was created.'); return }
    setSubmitting(true)
    try { setStatus(await customer.register(values) ?? '') } catch { setStatus('Your account could not be saved. Try again later.') }
    finally { setSubmitting(false) }
  }
  return <>
    <form onSubmit={submit} noValidate>
      <div className="grid grid-cols-2 gap-x-4 max-[600px]:grid-cols-1">
        <FormField id="firstName" label="First name" required autoComplete="given-name" value={values.firstName} onChange={value => change('firstName', value)} error={errors.firstName} />
        {!profile && <FormField id="middleName" label="Middle name" autoComplete="additional-name" value={values.middleName} onChange={value => change('middleName', value)} />}
        <FormField id="lastName" label="Last name" required autoComplete="family-name" value={values.lastName} onChange={value => change('lastName', value)} error={errors.lastName} />
        {!profile && <FormField id="suffix" label="Suffix" autoComplete="honorific-suffix" value={values.suffix} onChange={value => change('suffix', value)} />}
      </div>
      {profile ? <p className="mb-4 text-sm text-forest">Verified Google email · {customer?.profileEmail}</p> : <FormField id="email" label="Email address" required type="email" autoComplete="email" value={values.email} onChange={value => change('email', value)} error={errors.email}>
        {verified ? <span aria-label="Email verified" className="absolute right-2 top-2 flex h-9 items-center rounded-full bg-sage px-3 text-xs font-bold text-forest">✓ Verified</span>
          : <button type="button" onClick={verify} disabled={verifying} className="absolute right-2 top-2 flex h-9 min-w-[82px] items-center justify-center rounded-full bg-sage px-3 text-xs font-bold text-forest hover:bg-lime disabled:opacity-60">{verifying ? 'Verifying' : 'Verify'}</button>}
      </FormField>}
      {customer?.codes && !verified && codeRequest?.email === values.email.trim().toLowerCase() && <EmailCode key={values.email} initialMessage={codeRequest.message} email={values.email}
        purpose="registration" actions={customer.codes} onVerified={() => {
          setVerifiedEmail(values.email.trim().toLowerCase())
          setCodeRequest(undefined)
          setErrors(current => ({ ...current,email:undefined }))
        }} />}
      <div className="grid grid-cols-2 gap-x-4 max-[600px]:grid-cols-1">
        <FormField id="contactNumber" label="Contact number" required type="tel" autoComplete="tel" value={values.contactNumber} onChange={value => change('contactNumber', value)} error={errors.contactNumber} />
        <FormField id="dateOfBirth" label="Date of birth" required type="date" autoComplete="bday" value={values.dateOfBirth} onChange={value => change('dateOfBirth', value)} error={errors.dateOfBirth} />
      </div>
      {customer ? <div className="mb-[17px]"><label htmlFor="signup-originLocation" className="mb-2 block text-[13px] font-bold">Origin location</label>
        <select id="signup-originLocation" required value={values.originLocation} onChange={e => change('originLocation',e.target.value)}
          aria-invalid={!!errors.originLocation} aria-describedby="origin-error" className={fieldClass + ' w-full'}>
          <option value="">{customer.locations.length ? 'Select a city or municipality' : 'No locations available'}</option>
          {customer.locations.map(location => <option key={location.id} value={location.id}>{location.label}</option>)}
        </select><p id="origin-error" className="mt-1 text-xs text-error">{errors.originLocation || (!customer.locations.length && 'Location data is required to complete your account.')}</p>
      </div> : <><FormField id="originLocation" label="Origin location" required autoComplete="address-level2" value={values.originLocation} onChange={value => change('originLocation', value)} error={errors.originLocation} />
      <datalist id="origin-location-options">{suggestedLocations.map(location => <option key={location} value={location} />)}</datalist></>}
      {!profile && <div className="grid grid-cols-2 gap-x-4 max-[600px]:grid-cols-1">
        <FormField id="password" label="Password" required type="password" autoComplete="new-password" value={values.password} onChange={value => change('password', value)} error={errors.password} />
        <FormField id="confirmPassword" label="Confirm password" required type="password" autoComplete="new-password" value={values.confirmPassword} onChange={value => change('confirmPassword', value)} error={errors.confirmPassword} />
      </div>}
      <Button type="submit" disabled={submitting || startingGoogle} className="min-h-[52px] w-full justify-between px-[18px] text-sm">{submitting ? 'Saving…' : profile ? 'Complete profile' : 'Create account'}<ArrowUpRight size={16} aria-hidden="true" /></Button>
    </form>
    {status && <div role="status" className="mt-3 bg-lime px-[13px] py-[11px] text-xs leading-normal text-forest">
      <p>{status}</p>
      {verified && customer?.codes && <button type="button" className="mt-1 rounded-control font-bold hover:bg-sage" onClick={() => { setVerifiedEmail(''); setStatus('') }}>Verify email again</button>}
    </div>}
    {!profile && <><div className="my-[25px] flex items-center gap-[17px] whitespace-nowrap text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
    <Button type="button" variant="outline" disabled={startingGoogle || submitting} onClick={async () => {
      if (!onGoogleRegistration) { setGoogleStatus('Google account creation is not connected yet.'); return }
      setStartingGoogle(true)
      setGoogleStatus('')
      try { await onGoogleRegistration() }
      catch (error) { setGoogleStatus(error instanceof Error ? error.message : 'Google account creation is unavailable. Please try again later.') }
      finally { setStartingGoogle(false) }
    }} className="min-h-[52px] w-full gap-3 border-field-border bg-transparent text-sm text-ink hover:bg-sage">{googleIcon}{startingGoogle ? 'Opening Google…' : 'Sign up with Google'}</Button>
    {googleStatus && <p role="status" className="mt-3 bg-lime px-[13px] py-[11px] text-xs leading-normal text-forest">{googleStatus}</p>}
    <p className="mt-[25px] text-center text-[13px] text-muted">Already have an account? <Link href={signInHref} className="font-bold text-forest hover:underline hover:decoration-orange">Sign in</Link></p></>}
  </>
}
