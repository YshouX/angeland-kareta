'use client'

import { useActionState, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { saveCondition } from './condition-actions'

export type Condition = { id: string; facility: string; from: string; to: string; advisory: string; restricted: boolean }
type Facility = { id: string; name: string }

const field = 'w-full min-w-0 min-h-11 rounded-field border border-line bg-field px-3 py-2 text-base'

function ConditionForm({ facilities, today, condition }: { facilities: Facility[]; today: string; condition?: Condition }) {
  const [remove, setRemove] = useState(false)
  const [result, action, pending] = useActionState(saveCondition.bind(null, condition?.id), {})
  return <form action={action} className="grid gap-2 rounded-lg border border-line p-3" aria-busy={pending}
    data-reservations-pause={pending || remove ? 'true' : undefined}>
    <fieldset disabled={pending} className="grid min-w-0 gap-2">
      <div className="grid gap-2 @2xl:grid-cols-3">
        <label className="grid min-w-0 gap-1 text-sm">Affected area
          <select className={field} name="facility" defaultValue={condition?.facility || 'resort'}>
            <option value="resort">Entire resort</option>
            {facilities.map(facility => <option key={facility.id} value={facility.id}>{facility.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Start date
          <input className={field} type="date" name="from" required defaultValue={condition?.from ?? today} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">End date
          <input className={field} type="date" name="to" required defaultValue={condition?.to ?? today} />
        </label>
      </div>
      <label className="grid gap-1 text-sm">Customer advisory
        <textarea className={field} name="advisory" rows={2} required maxLength={500} defaultValue={condition?.advisory}
          placeholder="Describe the temporary condition and what guests should expect." />
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input className="size-4 accent-forest" type="checkbox" name="restricted" defaultChecked={condition?.restricted} />Restrict bookings for these dates
      </label>
      <div className="flex flex-wrap gap-2">
        {!remove && <button className="admin-button admin-primary min-h-11!" type="submit">{condition ? 'Save changes' : 'Add condition'}</button>}
        {condition && !remove && <button type="button" className="admin-button min-h-11!" onClick={() => setRemove(true)}>Remove condition</button>}
        {remove && <div role="group" aria-label="Confirm removal" className="flex flex-wrap items-center gap-2 text-sm">
          Remove this condition and its booking restriction?
          <button type="button" className="admin-button min-h-11!" onClick={() => setRemove(false)}>Cancel</button>
          <button type="submit" name="intent" value="remove" formNoValidate className="admin-button min-h-11! text-error">Confirm removal</button>
        </div>}
      </div>
    </fieldset>
    {pending && <div role="status"><span className="sr-only">Saving condition</span><Skeleton className="h-4 w-32" /></div>}
    {result.error && <p role="alert" className="text-sm text-error">{result.error}</p>}
    {result.saved && <p role="status" className="text-sm text-forest">{result.saved}</p>}
  </form>
}

export function FacilityConditionsPanel({ facilities, today, conditions }: { facilities: Facility[]; today: string; conditions: Condition[] }) {
  return <details className="@container rounded-lg border border-line bg-card px-3 py-1">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-forest">
      <TriangleAlert size={17} aria-hidden />Manage visit conditions
    </summary>
    <div className="grid gap-3 pb-3">
      <p className="text-sm text-muted">Advisories appear on affected dates. Restrict bookings only when guests cannot reserve those dates.</p>
      <ConditionForm facilities={facilities} today={today} />
      {conditions.map(condition => <details key={condition.id}>
        <summary className="min-h-11 cursor-pointer break-words py-2 text-sm font-semibold">
          {facilities.find(facility => facility.id === condition.facility)?.name ?? 'Entire resort'} · {condition.from} – {condition.to} · {condition.advisory}
          {condition.restricted && ' · Bookings restricted'}
        </summary>
        <ConditionForm condition={condition} facilities={facilities} today={today} />
      </details>)}
    </div>
  </details>
}
