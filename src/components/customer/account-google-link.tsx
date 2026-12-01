'use client'

import { useState, type FormEvent } from 'react'
import { beginGoogleLink } from '@/app/customer/actions'
import { GoogleIcon } from '@/components/shared/google-icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function AccountGoogleLink() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const password = new FormData(form).get('currentPassword')
    if (typeof password !== 'string' || !password) return
    setPending(true)
    setError('')
    try {
      const result = await beginGoogleLink(password)
      if (result.url) {
        form.reset()
        window.location.assign(result.url)
        return
      }
      setError(result.error ?? 'Google sign-in is currently unavailable.')
    } catch {
      setError('Google sign-in is currently unavailable.')
    }
    setPending(false)
  }

  return <details className="mt-3">
    <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg border border-forest px-3 text-sm font-semibold text-forest hover:bg-sage focus-visible:outline-2 focus-visible:outline-offset-2">
      <GoogleIcon />Link Google
    </summary>
    <form onSubmit={submit} className="mt-3 grid max-w-sm gap-2 text-sm">
      <p id="link-google-help" className="text-muted">Confirm your password, then choose the Google account with the same verified email.</p>
      <label htmlFor="link-google-password" className="font-medium">Current password</label>
      <Input id="link-google-password" name="currentPassword" type="password" autoComplete="current-password" required
        maxLength={1024} aria-describedby="link-google-help" className="min-h-11" />
      {error && <p role="alert" className="text-error">{error}</p>}
      <Button type="submit" disabled={pending} className="min-h-11 w-fit">{pending ? 'Opening Google…' : 'Continue to Google'}</Button>
    </form>
  </details>
}
