'use client'

import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export type EmailCodeActions = {
  send: (purpose: string, email: string) => Promise<{ error?: string; message?: string; retryAfter?: number; canVerify?: boolean }>
  confirm: (purpose: string, email: string, code: string) => Promise<{ verified: boolean; error?: string }>
}

export function EmailCode({ email, purpose, actions, onVerified, initialMessage }: {
  email: string; purpose: 'registration' | 'reset'; actions: EmailCodeActions; onVerified: () => void; initialMessage?: string
}) {
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(initialMessage !== undefined)
  const [status, setStatus] = useState(initialMessage ?? '')
  const [error, setError] = useState(false)
  const [pending, start] = useTransition()
  const run = (work: () => Promise<void>) => start(async () => {
    setStatus('')
    setError(false)
    try { await work() } catch {
      setError(true)
      setStatus('Email verification is temporarily unavailable.')
    }
  })
  function send() {
    run(async () => {
      const result = await actions.send(purpose,email)
      setStatus(result.error || result.message || '')
      setError(!!result.error)
      if (!result.error) { setCode(''); setSent(true) }
    })
  }
  return <section className="mb-4 rounded-field border border-line bg-explore p-3" aria-label="Email verification">
    {!sent ? <Button type="button" onClick={send} disabled={pending}>{pending ? 'Requesting…' : 'Send verification code'}</Button> :
      <><label htmlFor={purpose + '-code'} className="block text-sm font-semibold">8-digit email code</label>
      <Input id={purpose + '-code'} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,''))} className="my-2 bg-field" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending || code.length !== 8} onClick={() => run(async () => {
          const result = await actions.confirm(purpose,email,code)
          if (result.verified) onVerified()
          else { setError(true); setStatus(result.error || 'Could not verify the code. Try again or request a new code.') }
        })}>Verify code</Button>
        <Button type="button" variant="outline" onClick={send} disabled={pending}>Resend code</Button>
      </div></>}
    {status && <p role={error ? 'alert' : 'status'} className={'mt-2 text-xs ' + (error ? 'text-error' : 'text-muted')}>{status}</p>}
  </section>
}
