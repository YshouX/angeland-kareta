'use client'

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { changeCustomerPassword, sendAccountPasswordCode, verifyAccountPasswordCode } from '@/app/customer/(portal)/account/password-actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

type Method = 'current' | 'email'
type Stage = 'send' | 'code' | 'password'

function PasswordField({ label, name, current = false }: { label: string; name: string; current?: boolean }) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return <div className="grid gap-1">
    <label htmlFor={id} className="text-sm font-semibold">{label}</label>
    <div className="relative">
      <Input id={id} name={name} type={visible ? 'text' : 'password'} required maxLength={1024} autoComplete={current ? 'current-password' : 'new-password'}
        className="h-11 bg-field pe-12 text-base md:text-base" />
      <button type="button" aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()} aria-pressed={visible}
        onClick={() => setVisible(!visible)} className="absolute inset-y-0 end-0 grid min-w-11 place-items-center rounded-control text-forest hover:bg-sage focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
        <Icon size={19} aria-hidden />
      </button>
    </div>
  </div>
}

export function AccountPasswordDialog({ maskedEmail }: { maskedEmail: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<Method>('current')
  const [stage, setStage] = useState<Stage>('send')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [operation, setOperation] = useState('')
  const [pending, start] = useTransition()
  const inFlight = useRef(false)
  const verificationInput = useRef<HTMLInputElement>(null)
  const passwordForm = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!resendAt) return
    function tick() {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000))
      setSeconds(remaining)
      if (!remaining) clearInterval(timer)
    }
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [resendAt])

  useEffect(() => {
    if (!open || method !== 'email') return
    if (stage === 'code') verificationInput.current?.focus()
    if (stage === 'password') passwordForm.current?.querySelector<HTMLInputElement>('input[name="password"]')?.focus()
  }, [method, open, stage])

  function run(label: string, action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setOperation(label)
    setError('')
    setMessage('')
    start(async () => {
      try { await action() } catch { setError('The request could not be completed. Try again.') }
      finally { inFlight.current = false }
    })
  }

  function sendCode() {
    run('Sending code…', async () => {
      const result = await sendAccountPasswordCode()
      if (result.retryAfter) {
        setSeconds(result.retryAfter)
        setResendAt(Date.now() + result.retryAfter * 1000)
      }
      if (result.error) { setError(result.error); return }
      setCode('')
      setStage('code')
      setMessage(result.message ?? '')
      verificationInput.current?.focus()
    })
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    run('Verifying…', async () => {
      const result = await verifyAccountPasswordCode(code)
      if (!result.verified) { setError(result.error || 'The code could not be verified.'); return }
      setCode('')
      setStage('password')
    })
  }

  function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    run('Changing password…', async () => {
      const result = await changeCustomerPassword({
        method, current: String(data.get('current') ?? ''), password: String(data.get('password') ?? ''),
        confirmation: String(data.get('confirmation') ?? ''),
      })
      if (result.error) {
        if (result.verificationExpired) setStage('code')
        setError(result.error)
        return
      }
      setSuccess(result.notified ? 'Password changed. Other sessions were signed out.' :
        'Password changed. Other sessions were signed out. The email notification could not be sent.')
      setStage('send')
      setOpen(false)
      if (result.reauthenticate) router.replace('/sign-in?reset=complete')
    })
  }

  const showPassword = method === 'current' || stage === 'password'
  return <>
    <Dialog open={open} onOpenChange={next => {
      if (inFlight.current) return
      if (next) { setError(''); setMessage(''); setMethod('current') }
      setOpen(next)
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="mt-3 min-h-11 gap-2 rounded-lg"><LockKeyhole size={17} aria-hidden />Change Password</Button>
      </DialogTrigger>
      <DialogContent className="inset-0 m-auto h-fit translate-none gap-4 border-line p-4 text-ink shadow-dialog sm:max-w-[30rem] sm:p-6" showCloseButton={false}
        onEscapeKeyDown={event => { if (inFlight.current) event.preventDefault() }}
        onInteractOutside={event => { if (inFlight.current) event.preventDefault() }}>
        <div className="grid gap-2">
          <DialogTitle className="flex items-center gap-2.5 text-forest">
            <span className="grid size-9 shrink-0 place-items-center rounded-control bg-sage"><LockKeyhole size={19} aria-hidden /></span>
            Change Password
          </DialogTitle>
          <DialogDescription className="text-muted">Verify your identity to change your password.</DialogDescription>
        </div>
        <fieldset disabled={pending} className="grid min-w-0 grid-cols-2 gap-2">
          <legend className="mb-1 text-sm font-semibold">Verification method</legend>
          {([
            ['current', LockKeyhole, 'Use Current Password'],
            ['email', Mail, 'Verify via Email'],
          ] as const).map(([value, Icon, label]) => <label key={value}
            className="flex min-h-11 min-w-0 cursor-pointer flex-col justify-center gap-1.5 rounded-field border border-line bg-field px-2.5 py-2 text-sm font-semibold leading-snug focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-forest has-checked:border-selected-border has-checked:bg-sage has-checked:text-forest min-[460px]:flex-row min-[460px]:items-center min-[460px]:justify-start">
            <span className="inline-flex items-center gap-1.5">
              <input type="radio" name="verificationMethod" checked={method === value} className="size-4 shrink-0 accent-forest"
                onChange={() => { setMethod(value); setError(''); setMessage('') }} />
              <Icon size={16} className="shrink-0 text-forest" aria-hidden />
            </span>
            <span>{label}</span>
          </label>)}
        </fieldset>
        {error && <p role="alert" className="wrap-anywhere rounded-field border border-line bg-field px-3 py-2 text-sm text-error">{error}</p>}
        {message && <p role="status" className="wrap-anywhere text-sm text-muted">{message}</p>}
        {method === 'email' && stage !== 'password' && <p className="text-sm text-muted">Verification email <strong className="wrap-anywhere">{maskedEmail}</strong></p>}
        {method === 'email' && stage === 'send' && <Button type="button" className="min-h-11 justify-self-start" disabled={pending || seconds > 0} onClick={sendCode}>
          {pending ? operation : seconds > 0 ? 'Send code in ' + seconds + 's' : 'Send Verification Code'}
        </Button>}
        {method === 'email' && stage === 'code' && <form onSubmit={verify} className="grid gap-2">
          <label className="grid gap-1 text-sm font-semibold">8-digit verification code
            <Input ref={verificationInput} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, ''))} disabled={pending} className="min-h-11 bg-field text-base" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" disabled={pending || code.length !== 8}>{pending && operation === 'Verifying…' ? operation : 'Verify Code'}</Button>
            <Button type="button" variant="outline" className="min-h-11" onClick={sendCode} disabled={pending || seconds > 0}>
              {pending && operation === 'Sending code…' ? operation : seconds ? 'Resend code in ' + seconds + 's' : 'Resend Code'}
            </Button>
          </div>
        </form>}
        {showPassword && <form key={method} ref={passwordForm} onSubmit={change} className="grid gap-4">
          <fieldset className="grid min-w-0 gap-2.5" disabled={pending}>
            {method === 'current' ? <PasswordField label="Current password" name="current" current /> : <p role="status" className="text-sm text-forest">Email verified.</p>}
            <PasswordField label="New password" name="password" />
            <PasswordField label="Confirm new password" name="confirmation" />
            <p className="rounded-control bg-explore px-3 py-2 text-sm leading-snug text-muted">Use at least 8 characters with at least one non-space character.</p>
          </fieldset>
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
            <DialogClose asChild><Button type="button" variant="outline" className="min-h-11" disabled={pending}>Cancel</Button></DialogClose>
            <Button className="min-h-11" disabled={pending}>{pending ? operation : 'Change Password'}</Button>
          </div>
        </form>}
        {!showPassword && <DialogClose asChild><Button type="button" variant="outline" className="min-h-11 justify-self-end" disabled={pending}>Cancel</Button></DialogClose>}
        {pending && <div role="status"><span className="sr-only">{operation}</span><Skeleton className="h-4 w-32" /></div>}
      </DialogContent>
    </Dialog>
    {success && <p role="status" className="mt-2 text-sm font-semibold text-forest">{success}</p>}
  </>
}
