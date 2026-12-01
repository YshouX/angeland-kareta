import './reservations.css'

export default function LoadingReservations() {
  return <div className="reservation-module reservation-loading" role="status" aria-label="Loading reservations">
    <div className="reservation-skeleton-tabs" aria-hidden="true"><span /><span /><span /></div>
    {[1, 2, 3].map(index => <div className="customer-panel customer-skeleton" key={index} aria-hidden="true"><span /><span /><span /></div>)}
  </div>
}
