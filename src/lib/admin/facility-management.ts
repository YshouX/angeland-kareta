import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { facilityCategory } from '@/lib/facility-category'
import { readFacilityCrop } from '@/lib/facility-photo-crop'
import { mediaImage } from '@/lib/public-media-url'
import { categories, facilityTypes, FacilityInputError, readFacilityInput, type FacilityCategoryKey } from './facility-fields'

const activeRates = (now: Date) => ({
  where: { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
  orderBy: [{ effectiveFrom: 'desc' as const }, { id: 'desc' as const }],
})
export const rateUnit = (value: string) => value.trim().toLowerCase().replace(/[\s-]+/g, '_')

function currentRates(rates: { id: bigint; rateAmount: Prisma.Decimal; rateUnit: string; currency: string; effectiveFrom: Date }[], now: Date) {
  return [...new Map(rates.filter(rate => rate.effectiveFrom <= now).reverse().map(rate => [rateUnit(rate.rateUnit), rate])).entries()]
    .map(([unit, rate]) => ({ unit, label: rate.rateUnit, currency: rate.currency.trim(), amount: rate.rateAmount.toFixed(2) }))
}

export const publishedFacilityPhotos = { placementType: 'facility_photo', publishedAssetId: { not: null } } as const

export async function listAdminFacilities() {
  const now = new Date()
  const rows = await customerDb().facility.findMany({
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: {
      id: true, name: true, facilityType: true, minimumCapacity: true, capacity: true, operationalStatus: true,
      facilityRates: activeRates(now),
      mediaPlacements: { where: publishedFacilityPhotos, orderBy: [{ facilityCover: 'desc' }, { displayOrder: 'asc' }], take: 1,
        select: { publishedAltText: true, publishedAsset: { select: { storageKey: true } } } },
    },
  })
  return rows.map(row => ({
    id: row.id.toString(), name: row.name, category: facilityCategory(row.facilityType) ?? 'other' as const,
    minimumCapacity: row.minimumCapacity, capacity: row.capacity, status: row.operationalStatus,
    rates: currentRates(row.facilityRates, now),
    photo: mediaImage(row.mediaPlacements[0]?.publishedAsset?.storageKey, row.mediaPlacements[0]?.publishedAltText?.trim() || row.name),
  }))
}

export async function readAdminFacility(id: bigint) {
  const db = customerDb()
  const now = new Date()
  const [row, [version]] = await db.$transaction([
    db.facility.findUnique({ where: { id }, include: {
      facilityRates: activeRates(now), mediaPlacements: { where: publishedFacilityPhotos, orderBy: { displayOrder: 'asc' },
        select: { id: true, facilityCover: true, publishedAltText: true, publishedAsset: { select: { storageKey: true, facilityCrop: true } } } },
    } }),
    db.$queryRaw<{ revision: string }[]>`SELECT updated_at::text AS revision FROM public.tblfacilities WHERE id = ${id}`,
  ], { isolationLevel: 'RepeatableRead' })
  if (!row || !version) return null
  const cover = row.mediaPlacements.find(photo => photo.facilityCover) ?? row.mediaPlacements[0]
  return {
    id: row.id.toString(), revision: version.revision, name: row.name, category: facilityCategory(row.facilityType) ?? 'other' as const,
    minimumCapacity: row.minimumCapacity, capacity: row.capacity, status: row.operationalStatus, description: row.description,
    inclusions: row.inclusions, resortAccess: row.resortAccess,
    rates: currentRates(row.facilityRates, now), scheduled: row.facilityRates.some(rate => rate.effectiveFrom > now),
    photos: row.mediaPlacements.map(photo => {
      const alt = photo.publishedAltText?.trim() ?? ''
      return { id: photo.id.toString(), alt, isCover: photo.id === cover?.id,
        crop: readFacilityCrop(photo.publishedAsset?.facilityCrop),
        image: mediaImage(photo.publishedAsset?.storageKey, alt || row.name) }
    }),
  }
}

export async function lockFacility(db: Prisma.TransactionClient, id: bigint, revision: string) {
  const [row] = await db.$queryRaw<{ revision: string; at: Date }[]>`
    SELECT updated_at::text AS revision, greatest(date_trunc('milliseconds', clock_timestamp()),
      date_trunc('milliseconds', updated_at) + interval '1 millisecond') AS at
    FROM public.tblfacilities WHERE id = ${id} FOR UPDATE
  `
  if (!row || row.revision !== revision) throw new FacilityInputError('This facility changed in another session. Reload before saving.')
  return row.at
}

export async function saveFacility(actor: bigint, id: bigint | undefined, revision: string, input: ReturnType<typeof readFacilityInput>) {
  return customerDb().$transaction(async db => {
    await db.$queryRaw`SELECT 1 FROM public.angeland_require_permission(${actor}, 'facilities.edit')`
    if (!id) {
      // The creation nonce makes a replay return the same facility.
      await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${revision}, 0))`
      const prior = await db.auditLog.findFirst({ where: {
        entityName: 'tblfacilities', action: 'facility_created', userId: actor, details: { path: ['creation_nonce'], equals: revision },
      }, select: { recordId: true } })
      if (prior?.recordId) return prior.recordId
    }
    const at = id ? await lockFacility(db, id, revision) : new Date()
    const before = id ? await db.facility.findUniqueOrThrow({ where: { id } }) : null
    if (input.category === 'other' && (!before || facilityCategory(before.facilityType))) {
      throw new FacilityInputError('Choose one of the four facility categories.')
    }
    const facilityType = before && (facilityCategory(before.facilityType) ?? 'other') === input.category
      ? before.facilityType : facilityTypes[input.category as FacilityCategoryKey]
    if (!facilityType || (input.category !== 'other' && !categories.includes(input.category as FacilityCategoryKey))) {
      throw new FacilityInputError('Choose a valid facility category.')
    }
    const data = { name: input.name, description: input.description, minimumCapacity: input.minimumCapacity, capacity: input.capacity,
      operationalStatus: input.operationalStatus, facilityType, inclusions: input.inclusions, resortAccess: input.resortAccess, updatedAt: at }
    const facility = id ? await db.facility.update({ where: { id }, data }) : await db.facility.create({ data })
    const rates = await db.facilityRate.findMany({ where: { facilityId: facility.id, ...activeRates(at).where }, orderBy: activeRates(at).orderBy })
    const rateChanges: { unit: string; before: string | null; after: string | null }[] = []
    for (const { key, amount } of input.rates) {
      const matching = rates.filter(rate => rateUnit(rate.rateUnit) === key)
      const current = matching.filter(rate => rate.effectiveFrom < at)
      const next = matching.filter(rate => rate.effectiveFrom >= at).at(-1)
      const old = current[0]
      if (old?.currency.trim() && old.currency.trim() !== 'PHP') {
        throw new FacilityInputError('Existing non-peso prices are managed separately.')
      }
      const price = amount ? new Prisma.Decimal(amount) : null
      if (price && old?.rateAmount.equals(price) || !price && !old && !next) continue
      if (!price && next) throw new FacilityInputError('A scheduled price exists for this rate. Keep the rate until the schedule ends.')
      if (next && +next.effectiveFrom === +at) throw new FacilityInputError('A scheduled price starts now. Reload and try again.')
      if (current.length) await db.facilityRate.updateMany({ where: { id: { in: current.map(rate => rate.id) } }, data: { effectiveTo: at } })
      if (price) await db.facilityRate.create({ data: { facilityId: facility.id, rateUnit: key, rateAmount: price,
        effectiveFrom: at, effectiveTo: next?.effectiveFrom } })
      rateChanges.push({ unit: key, before: old?.rateAmount.toFixed(2) ?? null, after: price?.toFixed(2) ?? null })
    }
    if (input.operationalStatus === 'active') {
      const supported = await db.facilityRate.findMany({ where: { facilityId: facility.id, ...activeRates(at).where }, select: { rateUnit: true } })
      if (!supported.some(rate => ['day_tour', 'overnight'].includes(rateUnit(rate.rateUnit)))) {
        throw new FacilityInputError('Set a Day Tour or Overnight rate before activating this facility.')
      }
    }
    const snapshot = (row: typeof facility) => ({ name: row.name, description: row.description,
      minimumCapacity: row.minimumCapacity, capacity: row.capacity,
      status: row.operationalStatus, type: row.facilityType, inclusions: row.inclusions, resortAccess: row.resortAccess })
    await db.auditLog.create({ data: { userId: actor, action: id ? 'facility_updated' : 'facility_created',
      entityName: 'tblfacilities', recordId: facility.id.toString(), details: {
        before: before ? snapshot(before) : null, after: snapshot(facility), rates: rateChanges, ...(!id && { creation_nonce: revision }),
      } } })
    return facility.id.toString()
  })
}
