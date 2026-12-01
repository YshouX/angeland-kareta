import { Skeleton } from '@/components/ui/skeleton'

export default function LoadingFacilities() {
  return <section role="status" aria-label="Loading facilities" className="facility-catalog-results pt-1 min-[1120px]:pt-3">
    <span className="sr-only">Loading facilities…</span>
    <div aria-hidden="true" className="facility-category-tabs">
      {['w-32 sm:w-36', 'w-40 sm:w-44', 'w-24 sm:w-28', 'w-40 sm:w-44'].map((width, index) =>
        <Skeleton key={index} className={`h-11 shrink-0 rounded-control ${width}`} />)}
    </div>
    <Skeleton className="mt-2 mb-2 h-7 w-36 sm:mt-3 min-[1120px]:mb-3" />
    <div aria-hidden="true" className="customer-facility-grid">
      {[0, 1, 2, 3].map(item => <div key={item} className="customer-panel facility-card">
        <div className="facility-card-cover">
          <Skeleton className="size-full rounded-none" />
          <Skeleton className="absolute bottom-3 left-3 h-6 w-24 rounded-full bg-ivory" />
        </div>
        <div className="facility-card-body">
          <Skeleton className="h-6 w-3/4" />
          <div className="facility-card-rates">
            {[0, 1].map(rate => <div key={rate} className="facility-card-rate">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="mt-1 h-5 w-3/5" />
            </div>)}
          </div>
          <div className="facility-card-actions">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        </div>
      </div>)}
    </div>
  </section>
}
