import Link from 'next/link'
import { facilityBase } from '@/lib/customer/facility-options'

export default function FacilityNotFound() {
  return <section className="customer-panel mt-4 p-5">
    <h2>Facility not found</h2>
    <p className="mt-2 text-sm text-muted">This facility may have been removed from the catalog.</p>
    <Link className="customer-button mt-3" href={facilityBase}>Back to Facilities</Link>
  </section>
}
