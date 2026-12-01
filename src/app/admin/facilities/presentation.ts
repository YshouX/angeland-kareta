import { pesos } from '@/lib/customer/balance'
import type { listAdminFacilities, readAdminFacility } from '@/lib/admin/facility-management'

export type AdminFacilityRow = Awaited<ReturnType<typeof listAdminFacilities>>[number]
export type AdminFacility = NonNullable<Awaited<ReturnType<typeof readAdminFacility>>>

export function formatFacilityRate(rate: { amount: string; currency: string } | undefined) {
  if (!rate) return '—'
  return rate.currency === 'PHP' ? pesos(BigInt(rate.amount.replace('.', ''))) : rate.currency + ' ' + rate.amount
}
