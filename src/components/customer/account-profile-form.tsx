'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { updateCustomerProfile } from '@/app/customer/(portal)/account/actions'
import type { LocationOption, Profile, ProfileFields } from '@/lib/customer/profile'

const fields = [
  { name: 'firstName', label: 'First name', autoComplete: 'given-name', required: true, maxLength: 100 },
  { name: 'middleName', label: 'Middle name', autoComplete: 'additional-name', maxLength: 100 },
  { name: 'lastName', label: 'Last name', autoComplete: 'family-name', required: true, maxLength: 100 },
  { name: 'suffix', label: 'Suffix', autoComplete: 'honorific-suffix', maxLength: 30 },
  { name: 'contactNumber', label: 'Contact number', autoComplete: 'tel', required: true, type: 'tel', maxLength: 30 },
  { name: 'dateOfBirth', label: 'Date of birth', autoComplete: 'bday', required: true, type: 'date' },
] satisfies ReadonlyArray<{ name: ProfileFields; label: string; autoComplete: string; required?: boolean; type?: string; maxLength?: number }>

const fieldStyle = 'h-11 w-full min-w-0 rounded-field border border-field-border bg-field px-3 text-base shadow-none md:text-sm'

export function AccountProfileForm({ profile, locations, today }: { profile: Profile; locations: LocationOption[]; today: string }) {
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(profile)
  const [result, save, pending] = useActionState(updateCustomerProfile, {})
  const errors = result.errors

  useEffect(() => {
    const invalid = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    invalid?.focus()
  }, [errors])

  function change(name: ProfileFields, value: string) {
    setValues(previous => ({ ...previous, [name]: value }))
  }

  return <form ref={form} action={save} noValidate className="account-profile-form mt-3">
    <fieldset disabled={pending} className="grid min-w-0 gap-3 md:grid-cols-2">
      {fields.map(({ name, label, autoComplete, required, type, maxLength }) => {
        const id = 'profile-' + name
        const error = errors?.[name]
        return <div className="grid min-w-0 gap-1" key={name}>
          <label className="text-sm font-semibold text-ink" htmlFor={id}>
            {label}{!required && <span className="ml-2 text-xs font-normal text-muted">Optional</span>}
          </label>
          <Input id={id} name={name} className={fieldStyle} type={type ?? 'text'} autoComplete={autoComplete}
            maxLength={maxLength} max={type === 'date' ? today : undefined} required={required} value={values[name]}
            aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined}
            onChange={event => change(name, event.target.value)} />
          {error && <p id={id + '-error'} className="text-sm text-error">{error}</p>}
        </div>
      })}
      <div className="grid min-w-0 gap-1 md:col-span-2">
        <label className="text-sm font-semibold text-ink" htmlFor="profile-originLocation">Origin location</label>
        <select id="profile-originLocation" name="originLocation" className={fieldStyle} required value={values.originLocation}
          aria-invalid={errors?.originLocation ? true : undefined} aria-describedby={errors?.originLocation ? 'profile-originLocation-error' : undefined}
          onChange={event => change('originLocation', event.target.value)}>
          <option value="">Select a city or municipality</option>
          {locations.map(location => <option key={location.id} value={location.id}>{location.label}</option>)}
        </select>
        {errors?.originLocation && <p id="profile-originLocation-error" className="text-sm text-error">{errors.originLocation}</p>}
      </div>
    </fieldset>
    {result.error && <p className="mt-3 text-sm text-error" role="alert">{result.error}</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      <Button type="submit" disabled={pending || !locations.length} className="gap-2 rounded-lg">{pending ? 'Saving…' : 'Save changes'}</Button>
      <Button type="button" variant="outline" disabled={pending} onClick={() => router.replace('/customer/account')} className="gap-2 rounded-lg">
        Cancel
      </Button>
    </div>
  </form>
}
