'use client'

import { useState, type ReactNode, type Ref } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'

export const authInputClass = 'h-[52px] rounded-field border-field-border bg-field px-[14px] text-[15px] shadow-none'

export function AuthField({ id, name = id, label, type = 'text', autoComplete, value, onChange, error, icon, inputRef, maxLength, describedBy, className, required, readOnly }: {
  id: string
  name?: string
  label: string
  type?: 'text' | 'email' | 'password'
  autoComplete: string
  value: string
  onChange: (value: string) => void
  error?: string
  icon?: ReactNode
  inputRef?: Ref<HTMLInputElement>
  maxLength?: number
  describedBy?: string
  className?: string
  required?: boolean
  readOnly?: boolean
}) {
  const [visible, setVisible] = useState(false)
  const password = type === 'password'
  return <div className={className}>
    <label htmlFor={id} className="mb-2 block text-[13px] font-bold text-ink">{label}</label>
    <div className="relative">
      {icon && <span className="pointer-events-none absolute inset-y-0 left-3.5 grid place-items-center text-muted [&_svg]:size-[18px]" aria-hidden="true">{icon}</span>}
      <Input ref={inputRef} id={id} name={name} type={password && visible ? 'text' : type} autoComplete={autoComplete}
        inputMode={type === 'email' ? 'email' : undefined} value={value} onChange={event => onChange(event.target.value)}
        maxLength={maxLength} required={required} readOnly={readOnly} aria-invalid={Boolean(error)} aria-describedby={[describedBy, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
        className={`${authInputClass} ${icon ? 'pl-11 max-md:text-base' : ''} ${password ? 'pr-14' : ''}`} />
      {password && <button type="button" onClick={() => setVisible(!visible)} aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        aria-pressed={visible} className={`absolute right-1 top-1 grid size-11 place-items-center text-forest ${icon ? 'rounded-control hover:bg-sage' : ''}`}>
        {visible ? <EyeOff size={21} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={21} strokeWidth={1.75} aria-hidden="true" />}
      </button>}
    </div>
    {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs leading-[1.4] text-error">{error}</p>}
  </div>
}
