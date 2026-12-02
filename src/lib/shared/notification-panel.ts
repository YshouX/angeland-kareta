export type NotificationTone = 'green' | 'amber' | 'red' | 'muted'

export type PanelNotification = {
  id: string
  kind: 'booking' | 'change' | 'extension' | 'cancellation' | 'payment' | 'cash' | 'proof' | 'balance' | 'confirmed'
  title: string
  description: string
  detail?: string
  status?: { label: string; tone: NotificationTone }
  tone: NotificationTone
  createdAt: string
  unread: boolean
  href?: string
}

export type PanelFeed<T> = { items: T[]; unread: number; latest: string | null; next: string | null }
export type ReadNotifications = { id: string } | { through: string }
