export type NotificationKind = 'booking' | 'change' | 'extension' | 'cancellation' | 'payment' | 'cash' | 'proof' | 'balance'

export type NotificationItem = {
  id: string
  kind: NotificationKind
  customer: string
  reference: string
  reservationReference: string
  createdAt: string
  unread: boolean
  pending: boolean
  verified: boolean
  href: string
}

export type NotificationFeed = {
  items: NotificationItem[]
  unread: number
  pending: number
  latest: string | null
  next: string | null
}
