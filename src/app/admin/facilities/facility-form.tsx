'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { categories, editableRates, facilityCategoryLabels, operationalStatuses, rateKeys } from '@/lib/admin/facility-fields'
import { saveFacilityDetails } from './actions'
import type { AdminFacility } from './presentation'

const field = 'min-h-11 min-w-0 rounded-field border border-field-border bg-field px-3 text-base md:text-sm'
const multiline = field + ' py-2'

export function FacilityForm({ facility, revision, cancel }: { facility?: AdminFacility; revision: string; cancel: string }) {
  const [error, action, pending] = useActionState(saveFacilityDetails.bind(null, facility?.id ?? 'new', revision), '')
  const [values, setValues] = useState<Record<string, string>>({
    name: facility?.name ?? '', category: facility?.category ?? 'rooms',
    'minimum capacity': facility?.minimumCapacity?.toString() ?? '', capacity: facility?.capacity?.toString() ?? '',
    status: facility?.status ?? 'active', description: facility?.description ?? '', inclusions: facility?.inclusions.join('\n') ?? '',
    'resort access': facility?.resortAccess.join('\n') ?? '',
    ...Object.fromEntries(rateKeys.map(key => [key, facility?.rates.find(rate => rate.unit === key)?.amount ?? ''])),
  })
  const bind = (name: string) => ({ name, value: values[name], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues(current => ({ ...current, [name]: event.target.value })) })
  return <form action={action} className="grid gap-4" aria-busy={pending}>
    <fieldset disabled={pending} className="admin-card grid min-w-0 gap-4 p-4 sm:grid-cols-2 sm:p-5">
      <label className="grid gap-1 text-sm font-semibold">Facility name<Input {...bind('name')} maxLength={200} className="min-h-11" required /></label>
      <label className="grid gap-1 text-sm font-semibold">Category
        <select {...bind('category')} className={field}>{[...categories, ...(facility?.category === 'other' ? ['other' as const] : [])].map(value =>
          <option key={value} value={value}>{facilityCategoryLabels[value]}</option>)}</select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Minimum Pax<Input {...bind('minimum capacity')} type="number" min={1} max={2147483647}
        className="min-h-11" /></label>
      <label className="grid gap-1 text-sm font-semibold">Maximum Pax<Input {...bind('capacity')} type="number" min={1} max={2147483647}
        className="min-h-11" required={values.status === 'active'} /></label>
      <label className="grid gap-1 text-sm font-semibold">Operational status
        <select {...bind('status')} className={field}>{Object.entries(operationalStatuses).map(([key, label]) =>
          <option key={key} value={key}>{key === 'inactive' ? 'Inactive (archived)' : label}</option>)}</select>
      </label>
      <p className="text-sm text-muted sm:col-span-2">Inactive facilities are hidden from the booking catalog. Maintenance blocks availability checks.</p>
      <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Description<textarea {...bind('description')} rows={3} maxLength={3000} className={multiline} /></label>
      <label className="grid gap-1 text-sm font-semibold">Inclusions, one per line<textarea {...bind('inclusions')} rows={4} maxLength={3500} className={multiline} /></label>
      <label className="grid gap-1 text-sm font-semibold">Resort access, one per line<textarea {...bind('resort access')} rows={4} maxLength={3500} className={multiline} /></label>
    </fieldset>
    <fieldset disabled={pending} className="admin-card grid min-w-0 gap-3 p-4 sm:p-5">
      <h3 className="font-bold text-forest">Rates in Philippine pesos</h3>
      <p className="text-sm text-muted">Leave a rate empty when it does not apply. Existing reservations retain their recorded prices.</p>
      {facility?.scheduled && <p className="text-sm text-muted">Scheduled rates take effect on their recorded dates.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {rateKeys.map(key => {
          const rate = facility?.rates.find(item => item.unit === key)
          if (key === 'add_on' && !rate) return null
          if (rate && rate.currency !== 'PHP') return <p key={key} className="text-sm">{editableRates[key]}: {rate.currency} {rate.amount}</p>
          return <label key={key} className="grid gap-1 text-sm font-semibold">{editableRates[key]} rate
            <Input {...bind(key)} inputMode="decimal" maxLength={13} placeholder="Not offered" className="min-h-11" />
          </label>
        })}
      </div>
    </fieldset>
    {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={pending}>{pending ? 'Saving…' : facility ? 'Save Changes' : 'Add Facility'}</Button>
      <Button asChild variant="outline"><Link href={cancel}>Cancel</Link></Button>
    </div>
  </form>
}
