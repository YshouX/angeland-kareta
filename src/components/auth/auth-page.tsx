'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthField } from './auth-field'
import { Checkbox } from '@/components/ui/checkbox'
import { useBrowserStorage } from '@/lib/use-browser-storage'
import CustomerSignUpForm, { type CustomerRegistration } from '@/components/auth/customer-signup-form'
import { FacilityPhoto } from '@/components/customer/facility-photo'
import { BrandLogo, defaultBrandLogo } from '@/components/shared/brand-logo'
import { GoogleIcon } from '@/components/shared/google-icon'
import { bundledPark, bundledParkAlt, defaultSlides, defaultWebsiteName } from '@/lib/website-content'
import type { FacilityImage } from '@/lib/customer/facility-options'

export type AuthMode = 'signin' | 'signup' | 'reset'
type Field = 'name' | 'email' | 'password' | 'confirm'
const fallbackSlide: FacilityImage[] = [{ url: bundledPark, alt: '' }]

export function authHref(next: AuthMode, facilityId?: string) {
  const path = next === 'signin' ? '/sign-in' : next === 'signup' ? '/sign-up' : '/forgot-password'
  return facilityId ? `${path}?facility=${encodeURIComponent(facilityId)}` : path
}

function Brand({ light = false, logoSrc, websiteName }: { light?: boolean; logoSrc: string; websiteName: string }) {
  return <Link href="/" aria-label={`${websiteName}, back to the public site`} className={`inline-flex max-w-full min-w-0 items-center gap-[11px] ${light ? 'text-ivory' : 'text-forest'}`}>
    <BrandLogo src={logoSrc} />
    <span className="flex min-w-0 flex-col leading-[1.15]"><strong title={websiteName} className="truncate text-[15px] uppercase tracking-[.06em] max-[600px]:text-xs">{websiteName}</strong><small className="mt-[5px] text-[8px] tracking-[.17em] max-[600px]:text-[7px]">KARETA FALLS NATURE PARK</small></span>
  </Link>
}

export default function AuthPage({ mode, facilityId, facilityName, slides = defaultSlides, onVerifyEmail, onGoogleRegistration, onSignIn, customer, recovery, initialStatus = '', logoSrc = defaultBrandLogo, websiteName = defaultWebsiteName }: { mode: AuthMode; facilityId?: string; facilityName?: string; slides?: FacilityImage[]; onVerifyEmail?: (email: string) => Promise<boolean>; onGoogleRegistration?: () => Promise<void> | void; onSignIn?: (email: string, password: string, remember: boolean) => Promise<string | null>; customer?: CustomerRegistration; recovery?: ReactNode; initialStatus?: string; logoSrc?: string; websiteName?: string }) {
  const rememberedEmail = useBrowserStorage('reserba-remembered-email')
  const [slide, setSlide] = useState(0)
  const images = slides.length ? slides : fallbackSlide
  const selectedSlide = slide % images.length
  const [values, setValues] = useState<Record<Field, string>>({ name: '', email: '', password: '', confirm: '' })
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [remember, setRemember] = useState(false)
  const [emailEdited, setEmailEdited] = useState(false)
  const [rememberEdited, setRememberEdited] = useState(false)
  const [status, setStatus] = useState(initialStatus)
  const [signingIn, setSigningIn] = useState(false)
  const email = emailEdited ? values.email : rememberedEmail
  const rememberChecked = rememberEdited ? remember : Boolean(rememberedEmail)
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: ReturnType<typeof setInterval> | undefined
    const sync = () => { if (timer) clearInterval(timer); timer = undefined; if (images.length > 1 && !motion.matches && !document.hidden) timer = setInterval(() => setSlide(current => (current + 1) % images.length), 6000) }
    motion.addEventListener('change', sync); document.addEventListener('visibilitychange', sync); sync()
    return () => { if (timer) clearInterval(timer); motion.removeEventListener('change', sync); document.removeEventListener('visibilitychange', sync) }
  }, [images.length])
  const change = (field: Field, value: string) => { setValues(current => ({ ...current, [field]: value })); setErrors(current => ({ ...current, [field]: '' })) }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setStatus('')
    if (signingIn) return
    const next: Partial<Record<Field, string>> = {}
    const fields: Field[] = mode === 'signup' ? ['name', 'email', 'password', 'confirm'] : mode === 'reset' ? ['email'] : ['email', 'password']
    const submittedValues = { ...values, email }
    for (const field of fields) {
      const value = submittedValues[field].trim()
      if (!value) next[field] = field === 'email' ? 'Enter your email address.' : field === 'name' ? 'Enter your full name.' : 'Enter your password.'
      else if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) next[field] = 'Enter a valid email address.'
      else if (field === 'password' && mode === 'signup' && value.length < 8) next[field] = 'Use at least 8 characters.'
      else if (field === 'confirm' && value !== values.password) next[field] = 'Passwords do not match.'
    }
    setErrors(next)
    const first = fields.find(field => next[field])
    if (first) { document.getElementById(`${mode}-${first}`)?.focus(); return }
    if (mode === 'signin') { try { if (rememberChecked) localStorage.setItem('reserba-remembered-email', email.trim()); else localStorage.removeItem('reserba-remembered-email') } catch { /* Storage can be unavailable. */ } }
    if (mode === 'signin' && onSignIn) {
      setSigningIn(true)
      try {
        setStatus(await onSignIn(email, values.password, rememberChecked) ?? '')
      } catch {
        setStatus('Sign-in is temporarily unavailable. Try again later.')
      } finally {
        setSigningIn(false)
      }
      return
    }
    setStatus(mode === 'signin' ? 'This is a design prototype. Sign-in is not connected, and no reservation was submitted.' : mode === 'signup' ? 'Customer registration is not connected in this prototype. No account was created.' : 'Password reset is not connected in this prototype. No email was sent.')
  }
  const heading: Record<AuthMode, ReactNode> = { signin: <>Welcome <em className="font-normal not-italic text-forest">back!</em></>, signup: <>Create a <span className="inline-block whitespace-nowrap font-normal text-forest max-[390px]:whitespace-normal">Customer Account</span></>, reset: <>Forgot your <em className="font-normal not-italic text-forest">password?</em></> }
  return <>
    <a href="#auth-form" className="absolute -top-24 left-3 z-[100] bg-lime p-3 focus:top-3">{recovery ? 'Skip to password recovery' : 'Skip to sign-in form'}</a>
    <main className="min-h-dvh min-w-[320px] min-[981px]:grid min-[981px]:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] min-[1200px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section className={`relative h-[178px] min-w-0 overflow-hidden bg-forest text-ivory min-[601px]:h-[250px] min-[981px]:h-auto min-[981px]:min-h-dvh min-[981px]:sticky min-[981px]:top-0 min-[981px]:h-dvh min-[981px]:min-h-0 min-[981px]:self-start ${mode === 'signup' ? 'min-[981px]:sticky min-[981px]:top-0 min-[981px]:h-dvh min-[981px]:min-h-0 min-[981px]:self-start' : ''}`} aria-label="Angeland resort photo slideshow">
        <div className="absolute inset-x-5 top-[18px] z-20 min-[601px]:inset-x-[30px] min-[601px]:top-[25px] min-[981px]:inset-x-10 min-[981px]:top-[35px]"><Brand light logoSrc={logoSrc} websiteName={websiteName} /></div>
        <div aria-live="off" className="absolute inset-0">{images.map((image, index) => <div key={index} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${images.length}${image.alt ? `: ${image.alt}` : ''}`} aria-hidden={index !== selectedSlide} data-active={index === selectedSlide} className={`pointer-events-none absolute inset-0 transition-opacity duration-[450ms] motion-reduce:transition-none ${index === selectedSlide ? 'z-10 opacity-100' : 'z-0 opacity-0'}`}>
          <FacilityPhoto photo={{ ...image, alt: image.alt || bundledParkAlt }} fit="cover" imageClassName="object-[center_58%]"
            className="absolute inset-0 grid place-content-center justify-items-center gap-2 text-sm"
            sizes="(max-width: 980px) 100vw, (max-width: 1199px) 55vw, 60vw" eager={index === 0} />
          <div className="pointer-events-none absolute inset-0 bg-forest/30" /><div className="pointer-events-none absolute inset-[9px] border border-ivory/30 min-[601px]:inset-[13px] min-[981px]:inset-[19px]" />
          {image.alt && <div className="absolute bottom-[106px] left-10 right-10 hidden flex-col gap-[7px] min-[601px]:bottom-[30px] min-[601px]:left-[30px] min-[601px]:right-[230px] min-[601px]:flex min-[981px]:bottom-[106px] min-[981px]:left-10 min-[981px]:right-10"><strong className="max-w-[380px] wrap-anywhere font-display text-[30px] font-normal leading-[1.05] min-[981px]:text-[clamp(29px,3vw,42px)]">{image.alt}</strong></div>}
        </div>)}</div>
        {images.length > 1 && <div role="group" aria-label="Choose a resort photo" className="absolute bottom-2 right-[15px] z-20 flex items-center gap-1 min-[601px]:bottom-[18px] min-[601px]:right-[27px] min-[981px]:bottom-[31px] min-[981px]:left-10 min-[981px]:right-auto">{images.map((image, index) => <button key={index} type="button" aria-label={`Show slide ${index + 1}${image.alt ? `: ${image.alt}` : ''}`} aria-current={index === selectedSlide ? 'true' : undefined} onClick={() => setSlide(index)} className="grid size-11 place-items-center"><span className={`h-2 rounded-full border border-ivory transition-[width,background-color] duration-300 motion-reduce:transition-none ${index === selectedSlide ? 'w-6 border-lime bg-lime' : 'w-2 bg-transparent'}`} /></button>)}</div>}
      </section>
      <section className={`grid min-w-0 place-items-center px-5 pb-[50px] pt-[29px] min-[601px]:block min-[601px]:px-[30px] min-[601px]:pb-[70px] min-[601px]:pt-[50px] min-[981px]:grid min-[981px]:px-[clamp(34px,5.2vw,95px)] min-[981px]:py-14 ${mode === 'signup' ? 'min-[981px]:block min-[981px]:py-12' : ''}`} aria-label="Account access">
        <div id="auth-form" tabIndex={recovery ? -1 : undefined} className="mx-auto w-full max-w-[440px] min-[601px]:max-w-[480px] min-[981px]:max-w-[440px]">
          {recovery ?? <div className={mode === 'signup' ? 'mt-0 min-[601px]:mt-2 min-[981px]:mt-0' : 'mt-[30px] min-[601px]:mt-[38px] min-[981px]:mt-14'}>
            {mode !== 'signup' && <p className="text-[11px] font-bold tracking-[.16em] text-forest">{mode === 'signin' ? 'YOUR VISIT CONTINUES HERE' : 'ACCOUNT ACCESS'}</p>}
            <h1 className={`my-3 font-sans font-semibold leading-[1.08] tracking-[-.045em] text-balance ${mode === 'signup' ? 'text-[36px] min-[601px]:text-[40px] min-[981px]:text-[clamp(34px,3.2vw,42px)]' : 'text-[46px] min-[601px]:text-[clamp(40px,4.7vw,60px)]'}`}>{customer?.profileEmail ? 'Complete your profile' : heading[mode]}</h1>
            <p className={`max-w-[370px] wrap-anywhere text-sm leading-[1.55] text-muted max-[600px]:text-[13px] ${mode === 'signup' ? 'mb-5 max-[600px]:mb-4' : 'mb-8 max-[600px]:mb-[25px]'}`}>{customer?.profileEmail ? 'Review your name and add the remaining details to finish setting up your account.' : mode === 'signin' ? `Sign in to your ${websiteName} account to continue.` : mode === 'signup' ? 'Sign up to request a reservation and manage your bookings.' : 'Enter your email address to begin resetting your password.'}</p>
            {facilityName && mode !== 'reset' && <p className="mb-6 bg-lime px-[14px] py-3 text-xs">Selected facility: {facilityName}. {mode === 'signup'
              ? 'Create an account to continue to booking.' : 'Sign in to continue to booking.'}</p>}
            {mode === 'signup' && <>
              {initialStatus && <p role="status" className="mb-4 bg-lime px-[13px] py-[11px] text-xs leading-normal text-forest">{initialStatus}</p>}
              <CustomerSignUpForm signInHref={authHref('signin', facilityId)} googleIcon={<GoogleIcon />} onVerifyEmail={onVerifyEmail} onGoogleRegistration={onGoogleRegistration} customer={customer} />
            </>}
            {mode !== 'signup' && <form onSubmit={submit} noValidate>
              <AuthField id={`${mode}-email`} name="email" label="Email Address" type="email" autoComplete={mode === 'signin' ? 'username' : 'email'} value={email} onChange={value => { setEmailEdited(true); change('email', value) }} error={errors.email} className="mb-[19px] max-[600px]:mb-[17px]" />
              {mode !== 'reset' && <AuthField id={`${mode}-password`} name="password" label="Password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={values.password} onChange={value => change('password', value)} error={errors.password} className="mb-[19px] max-[600px]:mb-[17px]" />}
              {mode === 'signin' && <div className="-mt-0.5 mb-[21px] flex items-center justify-between gap-[15px] text-[13px] max-[390px]:flex-wrap max-[600px]:gap-2 max-[600px]:text-xs"><label className="inline-flex min-h-11 cursor-pointer items-center gap-[9px]"><Checkbox checked={rememberChecked} onCheckedChange={checked => { setRememberEdited(true); setRemember(checked === true) }} className="size-[18px] rounded-[3px] border-forest" /><span>Remember me</span></label><Link href={authHref('reset', facilityId)} className="ml-auto inline-flex min-h-11 items-center text-right font-bold text-forest hover:underline hover:decoration-orange">Forgot password?</Link></div>}
              <Button type="submit" disabled={signingIn} className="min-h-[52px] w-full justify-between px-[18px] text-sm">{signingIn ? 'Signing in…' : mode === 'signin' ? 'Sign In' : 'Continue'}<ArrowUpRight size={16} aria-hidden="true" /></Button>
              {status && <p role="status" className="mt-3 bg-lime px-[13px] py-[11px] text-xs leading-normal text-forest">{status}</p>}
            </form>}
            {mode === 'signin' && <><div className="my-[25px] flex items-center gap-[17px] whitespace-nowrap text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">Or continue with</div><Button type="button" variant="outline" disabled={signingIn} onClick={async () => {
              if (!onGoogleRegistration) { setStatus('Google sign-in is not connected in this prototype.'); return }
              setSigningIn(true)
              try { await onGoogleRegistration() } catch (error) { setStatus(error instanceof Error ? error.message : 'Google sign-in is temporarily unavailable.') }
              finally { setSigningIn(false) }
            }} className="min-h-[52px] w-full gap-3 border-field-border bg-transparent text-sm text-ink hover:bg-sage"><GoogleIcon />Continue with Google</Button></>}
            {mode !== 'signup' && <p className="mt-[25px] text-center text-[13px] text-muted">{mode === 'signin' ? <>Don’t have an account? <Link href={authHref('signup', facilityId)} className="font-bold text-forest hover:underline hover:decoration-orange">Sign up</Link></> : <Link href={authHref('signin', facilityId)} className="font-bold text-forest hover:underline hover:decoration-orange">← Back to Sign In</Link>}</p>}
          </div>}
        </div>
      </section>
    </main>
  </>
}
