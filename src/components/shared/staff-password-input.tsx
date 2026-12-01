'use client'

import { useId, useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { staffPasswordMaxLength, staffPasswordMinLength } from '@/lib/admin/staff-password'

export function StaffPasswordInput({ label, name, value, onChange, placeholder, requiredMark, descriptionId }: {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  requiredMark?: boolean
  descriptionId?: string
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const VisibilityIcon = visible ? EyeOff : Eye
  return <div className="grid min-w-0 gap-1">
    <label htmlFor={id} className="text-sm font-semibold">{label}{requiredMark && <span className="text-error" aria-hidden> *</span>}</label>
    <div className="relative min-w-0">
      <LockKeyhole size={17} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
      <Input id={id} name={name} type={visible ? 'text' : 'password'} value={value} onChange={event => onChange(event.target.value)}
        placeholder={placeholder} autoComplete="new-password" spellCheck={false} minLength={staffPasswordMinLength}
        maxLength={staffPasswordMaxLength} required aria-describedby={descriptionId} className="h-11 border-line bg-field ps-9 pe-12" />
      <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible}
        aria-label={(visible ? 'Hide ' : 'Show ') + label.toLowerCase()}
        className="absolute inset-y-0 end-0 grid min-w-11 place-items-center rounded-field text-forest hover:bg-explore" data-focus-inset>
        <VisibilityIcon size={17} aria-hidden />
      </button>
    </div>
  </div>
}
