import { guestCategories } from '@/lib/customer/booking-options'
import { facilityCategories, visitTypes } from '@/lib/customer/facility-options'
import { statuses } from './report-filters'
import { analyticsChannels, type AnalyticsQuery } from './analytics-filters'
import type { CollectedGroup } from './analytics-financial'
import type { UtilizationRow } from './analytics-utilization'

export const visitLabels = { day_tour: visitTypes.day_tour.label, overnight: visitTypes.overnight.label, unrecorded: 'Unrecorded' }
export const arrivalCategories = { ...guestCategories, unrecorded: 'Unrecorded admission category' }
export const ageLabels = { under18: 'Under 18', '18–29': '18–29', '30–44': '30–44', '45–59': '45–59', '60+': '60+', unrecorded: 'Unrecorded age' }
export const channels = { ...analyticsChannels, other: 'Other' }
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const number = (value: number) => new Intl.NumberFormat('en-PH').format(value)
export const percent = (value: number) => new Intl.NumberFormat('en-PH', { maximumFractionDigits: 1 }).format(value) + '%'
export const hours = (seconds: number) => (seconds / 3600).toFixed(2)
export const sumGroups = (rows: { count: number }[]) => rows.reduce((sum, row) => sum + row.count, 0)
export const rate = (booked: number, available: number) => available ? booked / available * 100 : null

export function lookup<T extends object>(map: T, key: string, fallback: string) {
  return Object.hasOwn(map, key) ? String(map[key as keyof T]) : fallback
}

export const bookingStatus = (status: string) => lookup(statuses, status, 'Other')
export const visitLabel = (visit: string) => lookup(visitLabels, visit, 'Unrecorded')
export const channelLabel = (channel: string) => lookup(channels, channel, 'Other')

export function filtersLabel(query: AnalyticsQuery) {
  return [query.visit && visitLabels[query.visit], query.category && facilityCategories[query.category],
    query.channel && channels[query.channel]].filter(Boolean).join(' · ') || 'All visits, facility categories, and channels'
}

export function moneyCents(amount: string) {
  const [whole, fraction = ''] = amount.split('.')
  const negative = whole.startsWith('-')
  const magnitude = BigInt(whole.replace(/^-/, '')) * BigInt(100) + BigInt(fraction.padEnd(2, '0').slice(0, 2))
  return negative ? -magnitude : magnitude
}

export function decimalMoney(cents: bigint) {
  const magnitude = (cents < 0 ? -cents : cents).toString().padStart(3, '0')
  return (cents < 0 ? '-' : '') + magnitude.slice(0, -2) + '.' + magnitude.slice(-2)
}

export function displayMoney(currency: string, cents: bigint) {
  const [whole, fraction] = decimalMoney(cents).split('.')
  const sign = cents < 0 ? '−' : ''
  const locale = new Intl.NumberFormat('en-PH').format(BigInt(whole.replace(/^-/, '')))
  return sign + (currency === 'PHP' ? '₱' : currency + ' ') + locale + '.' + fraction
}

export function collectionTotals(rows: CollectedGroup[], previous = false) {
  const totals = new Map<string, { amount: bigint; count: number }>()
  for (const row of rows) {
    if (row.previous !== previous) continue
    const total = totals.get(row.currency) ?? { amount: BigInt(0), count: 0 }
    totals.set(row.currency, { amount: total.amount + moneyCents(row.amount), count: total.count + row.count })
  }
  return totals
}

export function utilizationTotals(rows: UtilizationRow[], previous = false) {
  let booked = 0
  let available = 0
  for (const row of rows) {
    if (row.previous !== previous) continue
    booked += row.booked
    available += row.available
  }
  return { booked, available, percent: rate(booked, available) }
}

export function groups<T>(rows: T[], key: (row: T) => string, value: (row: T) => number) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const name = key(row)
    counts.set(name, (counts.get(name) ?? 0) + value(row))
  }
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}
