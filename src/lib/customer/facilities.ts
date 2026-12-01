import { Prisma } from '@/generated/prisma/client'
import { facilityCategory } from '@/lib/facility-category'
import { pesos } from './balance'
import { customerDb } from './db'
import { loadFacilityPhotos } from './facility-photos'
import { normalizeRate } from './reservation-options'
import { facilityCapacityLabel, facilityId, visitType, visitTypes, type FacilityDetails, type FacilityRate, type VisitType } from './facility-options'
import type { Facility } from '@/data/facilities'

const facilityFields = {
  id: true, name: true, facilityType: true, minimumCapacity: true, capacity: true, operationalStatus: true,
} satisfies Prisma.FacilitySelect

type RateRow = { facilityId: string; amount: string; currency: string; rateUnit: string; current: boolean }
type FacilityRow = Prisma.FacilityGetPayload<{ select: typeof facilityFields }>
const rateType = (row: RateRow) => visitType(normalizeRate(row.rateUnit))

export async function loadRates(db: Pick<Prisma.TransactionClient, '$queryRaw'>, ids: bigint[], date: Date) {
  const rates = new Map<string, RateRow[]>()
  if (!ids.length) return rates
  // Compare instants in PostgreSQL using explicit offsets, independent of the session time zone.
  const instant = date.toISOString()
  const rows = await db.$queryRaw<RateRow[]>`
    SELECT facility_id::text AS "facilityId", rate_amount::text AS amount, currency, rate_unit AS "rateUnit",
           effective_from <= ${instant}::timestamptz AS current
    FROM public.tblfacility_rates
    WHERE facility_id IN (${Prisma.join(ids)}) AND (effective_to IS NULL OR effective_to > ${instant}::timestamptz)
    ORDER BY effective_from DESC, id DESC
  `
  for (const row of rows) {
    const facilityRates = rates.get(row.facilityId)
    if (facilityRates) facilityRates.push(row)
    else rates.set(row.facilityId, [row])
  }
  return rates
}

export async function occupiedFacilities(db: Pick<Prisma.TransactionClient, '$queryRaw'>, ids: bigint[], window: { start: Date; end: Date }, excluding?: bigint) {
  if (!ids.length) return new Set<bigint>()
  const rows = await db.$queryRaw<{ id: bigint }[]>`
    SELECT DISTINCT facility_id AS id FROM public.tblreservation_items
    WHERE facility_id IN (${Prisma.join(ids)})
      AND blocking_period && tstzrange(${window.start.toISOString()}::timestamptz, ${window.end.toISOString()}::timestamptz, '[)')
      ${excluding === undefined ? Prisma.empty : Prisma.sql`AND reservation_id <> ${excluding}`}
  `
  return new Set(rows.map(row => row.id))
}

function price(row: RateRow) {
  return row.currency.trim() === 'PHP' ? pesos(BigInt(row.amount.replace('.', ''))) : row.currency.trim() + ' ' + row.amount
}

function listFields(facility: FacilityRow, rates: RateRow[] = []) {
  const options: FacilityRate[] = []
  for (const type of Object.keys(visitTypes) as VisitType[]) {
    if (!rates.some(row => rateType(row) === type)) continue
    const current = rates.find(row => row.current && rateType(row) === type)
    options.push({ type, price: current ? price(current) : null })
  }
  return {
    id: facility.id.toString(), name: facility.name, minimumCapacity: facility.minimumCapacity, capacity: facility.capacity,
    category: facilityCategory(facility.facilityType) ?? 'other' as const,
    operationalStatus: facility.operationalStatus, rates: options,
  }
}

export async function loadFacilities() {
  const db = customerDb()
  const rows = await db.facility.findMany({
    where: { operationalStatus: { not: 'inactive' } },
    select: facilityFields,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })
  const [photos, rates] = await Promise.all([
    loadFacilityPhotos(rows.map(row => row.id.toString()), true),
    loadRates(db, rows.map(row => row.id), new Date()),
  ])
  return rows.map(row => ({ ...listFields(row, rates.get(row.id.toString())), photos: photos.get(row.id.toString()) ?? [] }))
}

export async function loadPublicFacilities(): Promise<Facility[]> {
  if (!process.env.DATABASE_URL) return []
  try {
    const db = customerDb()
    const rows = await db.facility.findMany({
      where: { operationalStatus: 'active' },
      select: { ...facilityFields, description: true, inclusions: true, resortAccess: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
    const [photos, rates] = await Promise.all([
      loadFacilityPhotos(rows.map(row => row.id.toString())),
      loadRates(db, rows.map(row => row.id), new Date()),
    ])
    return rows.flatMap(row => {
      const id = row.id.toString()
      const facilityRates = rates.get(id) ?? []
      const detail = listFields(row, facilityRates)
      if (detail.category === 'other') return []
      const addOn = facilityRates.find(rate => rate.current && normalizeRate(rate.rateUnit) === 'add_on')
      return [{
        id, category: detail.category, name: detail.name, photoLabel: detail.name,
        capacity: detail.capacity ? facilityCapacityLabel(detail.minimumCapacity, detail.capacity) : undefined,
        day: detail.rates.find(rate => rate.type === 'day_tour')?.price ?? undefined,
        night: detail.rates.find(rate => rate.type === 'overnight')?.price ?? undefined,
        addOn: addOn ? price(addOn) : undefined,
        description: row.description ?? undefined, inclusions: row.inclusions, resortAccess: row.resortAccess,
        photos: photos.get(id) ?? [], bookable: Boolean(detail.capacity && detail.rates.length),
      }]
    })
  } catch (error) {
    console.error('Public facilities unavailable', error instanceof Error ? error.name : '')
    return []
  }
}

export async function loadFacility(value: string): Promise<FacilityDetails | null> {
  const id = facilityId(value)
  if (!id) return null
  const db = customerDb()
  const row = await db.facility.findUnique({
    where: { id },
    select: { ...facilityFields, description: true, inclusions: true, resortAccess: true },
  })
  if (!row) return null
  const [photos, rates] = await Promise.all([
    loadFacilityPhotos([value]),
    loadRates(db, [id], new Date()),
  ])
  return { ...listFields(row, rates.get(value)), description: row.description, inclusions: row.inclusions,
    resortAccess: row.resortAccess, photos: photos.get(value) ?? [] }
}

export async function loadActiveFacilitySelection(value: unknown) {
  const id = facilityId(value)
  if (!id || !process.env.DATABASE_URL) return null
  try {
    const facility = await customerDb().facility.findFirst({
      where: { id, operationalStatus: 'active' },
      select: { id: true, name: true },
    })
    return facility ? { id: facility.id.toString(), name: facility.name } : null
  } catch (error) {
    console.error('Facility selection unavailable', error instanceof Error ? error.name : '')
    return null
  }
}
