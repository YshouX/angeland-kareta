import type { LucideIcon } from 'lucide-react'

const statusTones = new Map([
  ['pending', 'pending'], ['pending review', 'pending'], ['awaiting verification', 'pending'],
  ['payment under review', 'pending'], ['cash due at resort', 'pending'],
  ['cash due', 'pending'], ['balance due', 'pending'], ['partially paid', 'pending'],
  ['unpaid', 'pending'], ['unverified', 'pending'], ['maintenance', 'pending'],
  ['confirmed', 'success'], ['verified', 'success'], ['approved', 'success'],
  ['paid', 'success'], ['paid in full', 'success'], ['reservation confirmed', 'success'], ['payment verified', 'success'],
  ['payment confirmed', 'success'], ['fully paid', 'success'],
  ['checked in', 'active'], ['processing', 'active'],
  ['completed', 'complete'],
  ['rejected', 'danger'], ['failed', 'danger'], ['reservation rejected', 'danger'], ['payment rejected', 'danger'],
  ['payment not accepted', 'danger'], ['proof of payment not accepted', 'danger'],
  ['refunded', 'refund'],
])

export function StatusBadge({ status, prefix = '', icon: Icon }: { status: string; prefix?: string; icon?: LucideIcon }) {
  const label = status === 'Payment Pending Review' ? 'Awaiting Verification' : status
  const tone = statusTones.get(label.toLowerCase()) ?? 'neutral'
  return <span className="customer-badge" data-tone={tone} data-icon={Icon ? '' : undefined}>
    {Icon && <Icon size={14} aria-hidden="true" />}{prefix}{label}
  </span>
}
