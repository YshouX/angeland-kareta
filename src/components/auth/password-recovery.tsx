'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Check, Circle, LockKeyhole, Mail, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { customerPasswordMaxLength, customerPasswordMinLength, validPassword } from '@/lib/customer/password-validation'
import { AuthField, authInputClass } from './auth-field'
import type { EmailCodeActions } from './email-code'
import './password-recovery.css'

type Request = { email: string; resendAt: number; step: 'email' | 'code' | 'password' }
type Pending = 'send' | 'verify' | 'reset'
type Feedback = { text: string; error?: boolean; invalidCode?: boolean }

const storageKey = 'reserba-password-recovery'
const emptySnapshot = () => ''
const subscribeToStoredRequest = () => () => {}
const steps = {
  email: { title: 'Forgot your password?', icon: Mail },
  code: { title: 'Check your email', icon: MailCheck },
  password: { title: 'Create a new password', icon: LockKeyhole },
  success: { title: 'Password reset successfully', icon: Check },
}
const submitClass = 'min-h-[52px] w-full justify-between px-[18px] text-sm'

function readStoredRequest() {
  try {
    const raw = sessionStorage.getItem(storageKey) ?? ''
    const request: Partial<Request> | null = raw ? JSON.parse(raw) : null
    return request && typeof request.email === 'string' && request.email.length <= 320 &&
      typeof request.resendAt === 'number' && Number.isFinite(request.resendAt) &&
      Date.now() < request.resendAt + 20 * 60_000 &&
      (request.step === 'email' || request.step === 'code' || request.step === 'password') ? raw : ''
  } catch { return '' }
}

function useResendSeconds(resendAt: number) {
  const remaining = useCallback(() => Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)), [resendAt])
  const subscribe = useCallback((notify: () => void) => {
    if (!remaining()) return () => {}
    const timer = window.setInterval(() => {
      notify()
      if (!remaining()) window.clearInterval(timer)
    }, 250)
    return () => window.clearInterval(timer)
  }, [remaining])
  return useSyncExternalStore(subscribe, remaining, () => 0)
}

function maskEmail(email: string) {
  const [local, domain] = email.split('@')
  const letters = Array.from(local)
  return domain ? `${letters.length > 1 ? letters[0] : ''}•••@${domain}` : '•••'
}

export function PasswordRecovery({ actions, reset, signInHref }: {
  actions: EmailCodeActions
  reset: (input: { email: string; password: string; confirmation: string }) => Promise<string | null>
  signInHref: string
}) {
  const storedRequest = useSyncExternalStore(subscribeToStoredRequest, readStoredRequest, emptySnapshot)
  const [requestOverride, setRequestOverride] = useState<Request | null>()
  const request = requestOverride === undefined && storedRequest ? JSON.parse(storedRequest) as Request : requestOverride
  const [enteredEmail, setEnteredEmail] = useState<string>()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [success, setSuccess] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>()
  const [pending, setPending] = useState<Pending>()
  const busy = useRef(false)
  const emailInput = useRef<HTMLInputElement>(null)
  const codeInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const step = success ? 'success' : request?.step ?? 'email'
  const { title, icon: Icon } = steps[step]
  const email = enteredEmail ?? request?.email ?? ''
  const seconds = useResendSeconds(request?.resendAt ?? 0)
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  const resendLabel = pending === 'send' ? 'Sending code…' : seconds ? `Resend code in ${clock}` : 'Resend code'
  const strong = validPassword(password)
  const match = confirmation !== '' && confirmation === password

  useEffect(() => {
    if (step === 'code') codeInput.current?.focus()
    if (step === 'password') passwordInput.current?.focus()
    if (step === 'success') heading.current?.focus()
  }, [step])

  function saveRequest(next: Request | null) {
    setRequestOverride(next)
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)
    } catch { /* Recovery can still continue without browser storage. */ }
  }

  async function run(action: Pending, work: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPending(action)
    setFeedback(undefined)
    try {
      await work()
    } catch {
      setFeedback({ text: 'Password recovery is temporarily unavailable. Try again shortly.', error: true })
    } finally {
      busy.current = false
      setPending(undefined)
    }
  }

  function send() {
    if (seconds) return
    const address = email.trim().toLowerCase()
    void run('send', async () => {
      const result = await actions.send('reset', address)
      const resendAt = Date.now() + (result.retryAfter ?? 0) * 1000
      if (result.error) {
        const canVerify = step === 'code' || result.canVerify
        if (result.retryAfter || result.canVerify) {
          saveRequest({ email: address, resendAt, step: canVerify ? 'code' : 'email' })
        }
        setFeedback(result.canVerify
          ? { text: 'A code was already requested. You can enter it below while you wait to resend.' }
          : { text: result.error, error: true })
        return
      }
      setEnteredEmail(undefined)
      setCode('')
      saveRequest({ email: address, resendAt, step: 'code' })
      setFeedback({ text: result.message ?? '' })
      if (step === 'code') codeInput.current?.focus()
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === 'email') send()
    if (step === 'code' && request && code.length === 8) {
      void run('verify', async () => {
        const result = await actions.confirm('reset', request.email, code)
        if (result.verified) {
          setCode('')
          saveRequest({ ...request, step: 'password' })
        } else {
          setFeedback({ text: result.error ?? 'Check the code or request a new one.', error: true, invalidCode: true })
          codeInput.current?.select()
        }
      })
    }
    if (step === 'password' && request && strong && match) {
      void run('reset', async () => {
        const error = await reset({ email: request.email, password, confirmation })
        if (error) {
          setFeedback({ text: error, error: true })
        } else {
          setPassword('')
          setConfirmation('')
          saveRequest(null)
          setSuccess(true)
        }
      })
    }
  }

  function editEmail(value: string) {
    setEnteredEmail(value)
    setFeedback(undefined)
    if (request && value.trim().toLowerCase() !== request.email) saveRequest(null)
  }

  return <div className="flex min-h-[30rem] flex-col justify-center py-1 max-[379px]:min-h-[32rem]" data-recovery-step={step}>
    <header className="mb-5 text-center">
      <div className={`mx-auto mb-3 grid size-12 place-items-center rounded-full bg-sage text-forest ${step === 'success' ? 'password-recovery-success' : ''}`}>
        <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
      </div>
      <h1 ref={heading} tabIndex={step === 'success' ? -1 : undefined} className="text-balance text-[28px] leading-tight font-semibold tracking-tight text-forest sm:text-[34px]">{title}</h1>
      {step !== 'password' && <p className="mx-auto mt-2 max-w-[38ch] text-pretty text-sm text-muted">
        {step === 'email' && 'Enter the email address you use to sign in.'}
        {step === 'code' && request && <>Enter the eight-digit code requested for <strong className="font-semibold wrap-anywhere text-ink">{maskEmail(request.email)}</strong>.</>}
        {step === 'success' && 'You can now sign in with your new password.'}
      </p>}
    </header>
    {step === 'success' ? <Button asChild className={submitClass}><Link href={signInHref}>Back to Sign In<ArrowUpRight size={16} aria-hidden="true" /></Link></Button> :
      <>
        <form onSubmit={submit} className="grid gap-3">
          {step === 'email' && <>
            <AuthField id="recovery-email" label="Email address" type="email" autoComplete="email" required maxLength={320} readOnly={Boolean(pending)}
              icon={<Mail />} inputRef={emailInput} value={email} onChange={editEmail} error={feedback?.error ? feedback.text : undefined} />
            <Button type="submit" disabled={Boolean(pending) || seconds > 0} className={submitClass}>
              {pending === 'send' ? 'Sending code…' : seconds ? resendLabel : 'Send verification code'}<ArrowUpRight size={16} aria-hidden="true" />
            </Button>
          </>}
          {step === 'code' && <>
            <div>
              <label htmlFor="recovery-code" className="mb-2 block text-[13px] font-bold">Verification code</label>
              <Input ref={codeInput} id="recovery-code" inputMode="numeric" autoComplete="one-time-code"
                value={code} onChange={event => { setCode(event.target.value.replace(/\D/g, '').slice(0, 8)); setFeedback(undefined) }}
                aria-invalid={Boolean(feedback?.invalidCode)} aria-describedby="recovery-feedback" readOnly={Boolean(pending)}
                className={`${authInputClass} text-center font-mono text-lg tracking-[.45em] tabular-nums`} />
            </div>
            <Button type="submit" disabled={Boolean(pending) || code.length !== 8} className={submitClass}>
              {pending === 'verify' ? 'Verifying…' : 'Verify Code'}<ArrowUpRight size={16} aria-hidden="true" />
            </Button>
          </>}
          {step === 'password' && <>
            <AuthField id="recovery-password" label="New password" type="password" autoComplete="new-password" icon={<LockKeyhole />}
              inputRef={passwordInput} value={password} onChange={setPassword} maxLength={customerPasswordMaxLength} describedBy="recovery-requirements" readOnly={Boolean(pending)} />
            <AuthField id="recovery-confirm" label="Confirm new password" type="password" autoComplete="new-password" icon={<LockKeyhole />}
              value={confirmation} onChange={setConfirmation} maxLength={customerPasswordMaxLength} describedBy="recovery-match" readOnly={Boolean(pending)} />
            <ul className="grid gap-1 text-xs text-muted">
              <PasswordRequirement id="recovery-requirements" met={strong}>Use {customerPasswordMinLength} or more characters, including a non-space character.</PasswordRequirement>
              <PasswordRequirement id="recovery-match" met={match}>{confirmation && !match ? 'Passwords do not match.' : 'Passwords match.'}</PasswordRequirement>
            </ul>
            <Button type="submit" disabled={Boolean(pending) || !strong || !match} className={submitClass}>
              {pending === 'reset' ? 'Resetting password…' : 'Reset Password'}<ArrowUpRight size={16} aria-hidden="true" />
            </Button>
          </>}
        </form>
        {step === 'code' && <div className="flex flex-wrap items-center justify-between gap-x-1">
          <Button type="button" variant="ghost" className="-ml-2 px-2 tabular-nums" disabled={Boolean(pending) || seconds > 0} onClick={send}>{resendLabel}</Button>
          <Button type="button" variant="ghost" className="-mr-2 px-2" disabled={Boolean(pending)} onClick={() => {
            setEnteredEmail('')
            setCode('')
            setFeedback(undefined)
            saveRequest(null)
            requestAnimationFrame(() => emailInput.current?.focus())
          }}>Change Email Address</Button>
        </div>}
        {step !== 'email' && <div id="recovery-feedback" className={`text-sm ${step === 'code' ? 'min-h-11' : ''}`}>
          {feedback?.text && <p role={feedback.error ? 'alert' : 'status'} className={feedback.error ? 'text-error' : 'text-muted'}>{feedback.text}</p>}
          {step === 'password' && feedback?.error && request && <Button type="button" variant="ghost" className="-ml-2 px-2" disabled={Boolean(pending)} onClick={() => {
            setPassword('')
            setConfirmation('')
            setFeedback(undefined)
            saveRequest({ ...request, step: 'code' })
          }}>Request another code</Button>}
        </div>}
        <Link href={signInHref} className="mt-2 inline-flex min-h-11 items-center justify-center gap-2 self-center rounded-control px-2 text-[13px] font-bold text-forest hover:underline">
          <ArrowLeft size={16} aria-hidden="true" />Back to Sign In
        </Link>
      </>}
  </div>
}

function PasswordRequirement({ id, met, children }: { id: string; met: boolean; children: ReactNode }) {
  const Icon = met ? Check : Circle
  return <li id={id} className={`flex items-start gap-2 ${met ? 'text-forest' : ''}`}>
    <Icon size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
    {children}<span className="sr-only">{met ? ' Requirement met.' : ' Requirement pending.'}</span>
  </li>
}
