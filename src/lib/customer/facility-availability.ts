import type { Prisma } from '@/generated/prisma/client'
import { dateOffset, manilaDate } from '@/lib/admin/report-filters'
import { normalizeRate } from './reservation-options'
import { visitWindow, type VisitType } from './facility-options'
import type { CalendarAvailability, DayAvailability, VisitDates, VisitEstimate } from './facility-availability-options'

type DB = Prisma.TransactionClient
type Window = NonNullable<ReturnType<typeof visitWindow>>
type Hold = { start: Date; end: Date }

const civilDate = (day: string) => new Date(day + 'T00:00:00Z')
const midnight = (day: string) => day + 'T00:00:00+08:00'
const lastVisitDate = (end: Date) => manilaDate(new Date(+end - 1))

// Serialize restriction changes against booking submission and confirmation.
export const facilityConditionLock = 'SELECT 1 FROM pg_advisory_xact_lock_shared(764193, 1)'

export async function lockFacilityConditions(db: DB, write = false) {
  if (write) await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(764193, 1)`
  else await db.$queryRawUnsafe(facilityConditionLock)
}

export async function facilityConditions(db: DB, ids: bigint[], from: string, to: string) {
  return db.facilityCondition.findMany({
    where: { OR: [{ facilityId: null }, { facilityId: { in: ids } }],
      startsOn: { lte: civilDate(to) }, endsOn: { gte: civilDate(from) } },
    orderBy: [{ startsOn: 'asc' }, { id: 'asc' }],
  })
}

export async function restrictingCondition(db: DB, ids: bigint[], window: { start: Date; end: Date }) {
  const conditions = await facilityConditions(db, ids, manilaDate(window.start), lastVisitDate(window.end))
  return conditions.find(condition => condition.restrictBooking)?.advisory
}

export async function calendarAvailability(db: DB, id: bigint, type: VisitType, month: string, range: VisitDates, now = new Date()): Promise<CalendarAvailability> {
  const first = civilDate(month)
  first.setUTCMonth(first.getUTCMonth() + 1, 0)
  const count = first.getUTCDate()
  const last = dateOffset(month, count - 1)
  const start = range.from && range.from < month ? range.from : month
  // Include the next night for arrivals on the last visible day or on the selected checkout date.
  const end = range.to > last ? range.to : last
  const until = end >= '9999-12-30' ? '9999-12-31' : dateOffset(end, 2)
  const [facility, conditions, rates, holds] = await Promise.all([
    db.facility.findUnique({ where: { id }, select: { operationalStatus: true, capacity: true } }),
    facilityConditions(db, [id], start, until),
    db.facilityRate.findMany({
      where: { facilityId: id, effectiveFrom: { lte: new Date(midnight(until)) },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date(midnight(start)) } }] },
      select: { rateUnit: true, currency: true, rateAmount: true, effectiveFrom: true, effectiveTo: true },
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
    }),
    db.$queryRaw<Hold[]>`
      SELECT lower(blocking_period) AS start, upper(blocking_period) AS "end"
      FROM public.tblreservation_items WHERE facility_id = ${id}
        AND blocking_period && tstzrange(${midnight(start)}::timestamptz, ${midnight(until)}::timestamptz, '[)')
    `,
  ])
  const issue = facility?.operationalStatus === 'maintenance' ? 'This facility is undergoing maintenance.'
    : facility?.operationalStatus !== 'active' ? 'This facility is temporarily closed for online bookings.'
      : !facility.capacity ? 'Capacity for this facility is unavailable.' : ''
  const today = manilaDate(now)
  const rateAt = (at: Date) => {
    const rate = rates.find(row => normalizeRate(row.rateUnit) === type && row.effectiveFrom <= at && (!row.effectiveTo || row.effectiveTo > at))
    const cents = rate?.currency.trim() === 'PHP' ? Number(rate.rateAmount.toFixed(2).replace('.', '')) : 0
    return cents > 0 ? cents : null
  }
  const activeConditions = (from: string, to: string) => {
    const starts = civilDate(from), ends = civilDate(to)
    return conditions.filter(condition => condition.startsOn <= ends && condition.endsOn >= starts)
  }
  // Match occupiedFacilities and the database's half-open blocking periods.
  const overlapsBooking = ({ start, end }: Window) => holds.some(hold => hold.start < end && hold.end > start)

  function assess(window: Window) {
    const advisories = activeConditions(manilaDate(window.start), lastVisitDate(window.end))
    const rate = rateAt(window.start)
    const blocked = advisories.find(condition => condition.restrictBooking)
    const booked = overlapsBooking(window)
    const reason = issue || blocked?.advisory || (booked ? 'Fully booked for this visit period.' :
      window.start <= now ? 'Check-in time has passed.' : !rate ? 'No applicable rate for this visit.' : '')
    return { advisories, rate, reason, booked, blocked }
  }

  const days: CalendarAvailability['days'] = {}
  for (let i = 0; i < count; i++) {
    const day = dateOffset(month, i)
    const role = type === 'overnight' ? (range.from && day > range.from ? 'checkout' : 'arrival') : undefined
    const window = role === 'checkout' ? visitWindow(type, range.from, day) : visitWindow(type, day)
    if (!window || day < today) {
      days[day] = { tone: 'available', disabled: true, role, reason: 'Date unavailable.' }
      continue
    }
    const relevant = assess(window)
    const tone: DayAvailability['tone'] = issue || relevant.blocked ? 'uncertain' :
      relevant.booked ? 'booked' : relevant.advisories.length ? 'uncertain' : 'available'
    days[day] = { tone, disabled: !!relevant.reason, role, reason: relevant.reason || relevant.advisories[0]?.advisory }
  }

  const window = range.from && (type === 'day_tour' || range.to) ? visitWindow(type, range.from, range.to || undefined) : null
  let estimate: VisitEstimate | null = null
  if (window) {
    const { rate, reason, advisories } = assess(window)
    const total = rate === null ? null : rate * Math.max(window.nights, 1)
    const error = reason || (total !== null && total > 999_999_999_999 ? 'The rental total exceeds the supported payment amount.' : '')
    const newArrival = !error && type === 'overnight' ? visitWindow(type, window.departure) : null
    estimate = { rate, total, available: !error, reason: error || undefined,
      advisories: [...new Set(advisories.map(row => row.advisory))],
      checkoutBookedForArrival: newArrival ? overlapsBooking(newArrival) : undefined }
  }
  return { days, estimate, advisories: [...new Set([issue,
    ...activeConditions(month, last).map(row => row.advisory)].filter(Boolean))] }
}
