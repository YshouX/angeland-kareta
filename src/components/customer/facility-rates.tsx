import Link from 'next/link'
import { AlertCircle, ArrowRight, Moon, Sun } from 'lucide-react'
import { bookingHref } from '@/lib/customer/booking-options'
import { visitTypes, type ListedFacility } from '@/lib/customer/facility-options'

export function FacilityRates({ facility }: {
  facility: Pick<ListedFacility, 'id' | 'capacity' | 'operationalStatus' | 'rates'>
}) {
  const canBook = facility.operationalStatus === 'active' && !!facility.capacity && facility.rates.length > 0

  return <section id="booking" className="customer-panel scroll-mt-4 p-4 sm:p-5" aria-labelledby="booking-heading">
    <h2 id="booking-heading">Facility Rates</h2>
    <p className="mt-1 text-xs uppercase text-muted">Per facility</p>
    <div className="mt-2.5 grid auto-cols-fr grid-flow-col gap-2.5">
      {facility.rates.map(rate => {
        const schedule = visitTypes[rate.type]
        const Icon = rate.type === 'day_tour' ? Sun : Moon
        return <div key={rate.type} className="rounded-lg bg-sage p-2.5 sm:p-3">
          <p className="inline-flex items-center gap-2 text-sm text-forest"><Icon size={16} className="shrink-0" aria-hidden />{schedule.label}</p>
          <strong className="block text-lg leading-tight wrap-anywhere text-[var(--color-portal-green)] sm:text-2xl">{rate.price ?? 'See booking for rate'}</strong>
          <p className="mt-1 text-[11px] text-muted">{schedule.arrival} – {schedule.departure}{schedule.nights ? ', next day' : ''}</p>
        </div>
      })}
      {!facility.rates.length && <p className="text-sm text-muted">No visit rates are published for this facility.</p>}
    </div>
    {canBook ? <Link href={bookingHref(facility.id)}
      className="customer-button customer-primary mt-3! w-full min-h-11! [scroll-margin-block-end:var(--customer-nav-clearance)]">
      Book Now <ArrowRight size={16} aria-hidden />
    </Link> : <div className="mt-4 flex gap-2 rounded-lg bg-[#f8eedc] p-3 text-sm text-[#804713]">
      <AlertCircle className="shrink-0" size={18} aria-hidden />
      <div><strong>Unavailable</strong><p>{facility.operationalStatus === 'maintenance' ? 'This facility is undergoing maintenance.'
        : facility.operationalStatus !== 'active' ? 'This facility is currently closed.'
        : !facility.capacity ? 'Capacity has not been confirmed for this facility.' : 'No bookable visit types are published.'}</p></div>
    </div>}
  </section>
}
