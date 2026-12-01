'use client'

import Link from 'next/link'
import { facilityBase } from '@/lib/customer/facility-options'

export default function FacilitiesError({ retry }: { retry: () => void }) {
  return <section role="alert" className="customer-panel mt-4 p-5">
    <h2>Facility information is unavailable</h2>
    <p className="mt-2 text-sm text-muted">We couldn’t load the facility information. Try again in a moment.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={retry} className="customer-button customer-primary">Try again</button>
      <Link className="customer-button" href={facilityBase}>Back to Facilities</Link>
    </div>
  </section>
}
