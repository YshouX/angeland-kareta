import { customerDb } from './db'
import { requireCustomer } from './identity'
import { pesos } from './balance'
import { manila, manilaDate } from '@/lib/admin/report-filters'
import type { Prisma } from '@/generated/prisma/client'
import { loadFacilityPhotos } from './facility-photos'
import { customerTransactionLabel, methodLabel, transactionStatus } from './payment-options'
import { reservationMoney } from './reservation-payment'
import { requestLabels, timeText, type RequestType } from './reservation-options'
import { financialFields, paymentFields as reservationPaymentFields } from './reservations'

const time24 = new Intl.DateTimeFormat('en-GB',{ timeZone:manila,hour:'2-digit',minute:'2-digit',hourCycle:'h23' })
const day = new Intl.DateTimeFormat('en-GB',{ timeZone:manila,day:'numeric',month:'short',year:'numeric' })
const weekday = new Intl.DateTimeFormat('en-GB',{ timeZone:manila,weekday:'short',day:'numeric',month:'short',year:'numeric' })
const visitDays = (from: Date, to: Date) => day.formatRange(from,to)
const proposedSchedule = (date: Date | null) => date ? { day: weekday.format(date), time: timeText(date) } : null
const statuses: Record<string,string> = { pending:'Pending', confirmed:'Confirmed', checked_in:'Checked In', checked_out:'Completed', cancelled:'Cancelled', no_show:'No Show', rejected:'Rejected' }
const rateUnit = (unit: string) => unit.toLowerCase().trim().replace(/[\s-]+/g,'_')

const visitFields = {
  id:true, referenceCode:true, bookedStartAt:true, bookedEndAt:true, guestCount:true, reservationStatus:true,
  items:{ orderBy:{ id:'asc' }, select:{ rateUnit:true, facility:{ select:{ id:true,name:true } } } },
} satisfies Prisma.ReservationSelect

type VisitRow = Prisma.ReservationGetPayload<{ select: typeof visitFields }>
function visitType(row: VisitRow) {
  const units = new Set(row.items.map(item => rateUnit(item.rateUnit)).filter(unit => unit === 'day_tour' || unit === 'overnight'))
  if (units.size === 1) return units.has('overnight') ? 'Overnight' : 'Day Tour'
  const sameDay = manilaDate(row.bookedStartAt) === manilaDate(row.bookedEndAt)
  if (sameDay && time24.format(row.bookedStartAt) === '06:00' && time24.format(row.bookedEndAt) === '17:00') return 'Day Tour'
  if (+row.bookedEndAt - +row.bookedStartAt === 22 * 3600000 && time24.format(row.bookedStartAt) === '14:00') return 'Overnight'
  return 'Scheduled visit'
}
function visit(row: VisitRow) {
  const facilities = [...new Map(row.items.map(item => [item.facility.id,item.facility.name])).values()]
  return { id:row.id.toString(), reference:row.referenceCode, facility:facilities.join(', ') || 'Facility unavailable',
    pax:row.guestCount, type:visitType(row), status:statuses[row.reservationStatus] ?? row.reservationStatus,
    dates:visitDays(row.bookedStartAt,row.bookedEndAt), startDay:weekday.format(row.bookedStartAt), endDay:weekday.format(row.bookedEndAt),
    startTime:timeText(row.bookedStartAt), endTime:timeText(row.bookedEndAt) }
}

async function facilityPhoto(facility: bigint | undefined) {
  if (!facility) return null
  const id = facility.toString()
  return (await loadFacilityPhotos([id], true)).get(id)?.[0] ?? null
}

const paymentFields = { id:true, referenceNumber:true, amount:true, currency:true, paymentMethod:true, verificationSource:true, paymentStatus:true, paymentDate:true, createdAt:true,
  proof: { select: { paymentId: true } } } satisfies Prisma.PaymentSelect

async function balances(customerId: bigint, nextId?: bigint) {
  const payments = { select: { ...reservationPaymentFields, proof: { select: { paymentId: true } } } } satisfies Prisma.PaymentFindManyArgs
  const records = await customerDb().reservation.findMany({
    where:{ customerId,reservationStatus:{ in:['pending','confirmed','checked_in','checked_out'] } },
    orderBy:[{ bookedStartAt:'asc' },{ id:'asc' }],
    select:{ ...visitFields, ...financialFields, payments, extensions: {
      ...financialFields.extensions, select: { ...financialFields.extensions.select, payments },
    } },
  })
  const candidates = records.map(row => {
    const money = reservationMoney(row)
    return { row, money }
  })
  const next = candidates.find(candidate => candidate.row.id === nextId)
  const chosen = (next?.money.balance && next.money.balance > 0 ? next : undefined)
    ?? candidates.find(({ money }) => money.balance !== null && money.balance > 0)
    ?? (next?.money.balance === null ? next : undefined)
    ?? candidates.find(({ money }) => money.balance === null)
  if (!chosen) return null

  const { row, money } = chosen
  const pending = [...row.payments, ...row.extensions.flatMap(extension => extension.payments)]
    .filter(payment => transactionStatus(payment) === 'review')
  return {
    amount: money.balance === null ? null : pesos(money.balance),
    verified: money.paid !== null && money.paid > 0 ? pesos(money.paid) : null,
    reservation: visit(row),
    cash: pending.some(payment => methodLabel(payment) === 'Cash'),
    proof: pending.some(payment => methodLabel(payment) !== 'Cash' && payment.proof),
    manual: pending.some(payment => methodLabel(payment) !== 'Cash' && !payment.proof),
    processing: money.processing,
  }
}

export async function loadCustomerDashboard() {
  const identity = await requireCustomer()
  const customerId = BigInt(identity.customerId)
  const db = customerDb()
  const [next, recent, paid, changes, extensions] = await Promise.all([
    db.reservation.findFirst({ where:{ customerId,bookedEndAt:{ gt:new Date() },reservationStatus:{ in:['confirmed','checked_in'] } },
      orderBy:[{ bookedStartAt:'asc' },{ id:'asc' }],select:visitFields }),
    db.reservation.findMany({ where:{ customerId }, take:3, orderBy:[{ createdAt:'desc' },{ id:'desc' }],select:visitFields }),
    db.payment.findMany({ where:{ OR:[{ reservation:{ customerId } },{ reservationExtension:{ reservation:{ customerId } } }] },
      take:3,orderBy:[{ createdAt:'desc' },{ id:'desc' }],select:{ ...paymentFields,
        reservation:{ select:{ referenceCode:true } },reservationExtension:{ select:{ reservation:{ select:{ referenceCode:true } } } },
      } }),
    db.reservationChangeRequest.findMany({ where:{ requestStatus:'pending', requestedBy:BigInt(identity.userId), reservation:{ customerId } },take:3,
      orderBy:[{ createdAt:'desc' },{ id:'desc' }],select:{ id:true,requestType:true,createdAt:true,requestedStartAt:true,requestedEndAt:true,requestedGuestCount:true,
        requestedFacility:{ select:{ name:true } }, requestReason:true, reservation:{ select:visitFields } } }),
    db.reservationExtension.findMany({ where:{ extensionStatus:'pending',reservation:{ customerId } },take:3,
      orderBy:[{ createdAt:'desc' },{ id:'desc' }],select:{ id:true,createdAt:true,additionalHours:true,requestedEndAt:true,requestReason:true,
        reservation:{ select:visitFields } } }),
  ])
  const [balance, photo] = await Promise.all([balances(customerId,next?.id),facilityPhoto(next?.items[0]?.facility.id).catch(() => null)])
  const pending = [
    ...changes.map(r => {
      const kind: RequestType = r.requestType === 'cancellation' ? 'cancellation' : 'change'
      return { id:kind + '-' + r.id, date:r.createdAt, kind, visit:visit(r.reservation), reason:r.requestReason,
        arrival:proposedSchedule(r.requestedStartAt), departure:proposedSchedule(r.requestedEndAt), pax:r.requestedGuestCount,
        facility:r.requestedFacility?.name, hours:null }
    }),
    ...extensions.map(r => ({ id:'extension-' + r.id, date:r.createdAt, kind:'extension' as const, visit:visit(r.reservation), reason:r.requestReason,
      arrival:null, departure:proposedSchedule(r.requestedEndAt), pax:null, facility:undefined, hours:r.additionalHours.toString() })),
  ].sort((a,b) => +b.date - +a.date || a.id.localeCompare(b.id)).slice(0,3)
    .map(request => ({ ...request, title:requestLabels[request.kind] + ' Request' }))
  return { next:next ? visit(next) : null, photo, balance, recent:recent.map(visit), pending,
    payments:paid.map(p => ({
      id:p.id.toString(), reference:p.referenceNumber || '—', reservation:p.reservation?.referenceCode ?? p.reservationExtension?.reservation.referenceCode ?? '—',
      date:day.format(p.paymentDate ?? p.createdAt), method:methodLabel(p),
      dateLabel: p.paymentDate ? 'Payment date' : p.proof || p.paymentStatus === 'pending' ? 'Submitted on' : 'Recorded on',
      amount:p.currency.trim() === 'PHP' ? pesos(BigInt(p.amount.toFixed(2).replace('.',''))) : p.currency.trim() + ' ' + p.amount.toFixed(2),
      status:customerTransactionLabel(p, !!p.proof),
    })),
  }
}
