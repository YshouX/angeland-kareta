import { AdminRowAction } from '@/components/admin/row-action'
import { pesos } from '@/lib/customer/balance'
import { bookingChannelLabel, dateTimeText } from '@/lib/customer/reservation-options'
import { BookingStatus, type Booking } from './booking-card'
import { bookingDetailsUrl, type BookingFilters } from './booking-filters'

const columns = [
  ['Reservation', '17.5%'], ['Customer', '10.5%'], ['Facility', '12.5%'], ['Visit schedule', undefined],
  ['Pax', '5%'], ['Payment', '11%'], ['Status', '11.5%'], ['Action', undefined],
] as const

export function BookingTable({ bookings, filters }: { bookings: Booking[]; filters: BookingFilters }) {
  return <div className="admin-table-scroll px-2 pt-2 sm:px-4">
    <table role="table" className="admin-booking-table table-fixed wrap-anywhere" aria-label="Reservation bookings">
      <thead><tr role="row">{columns.map(([label, width]) => <th key={label} scope="col" role="columnheader" data-field={label === 'Action' ? 'action' : undefined}
        style={{ width }}>{label}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {bookings.map(({ row, money }) => {
          const id = String(row.id)
          const payment = money.pendingVerification ? 'Awaiting verification'
            : money.processing ? 'Processing'
              : money.balance !== null && money.balance > BigInt(0) ? `${pesos(money.balance)} due` : money.status
          return <tr key={id} role="row">
            <th scope="row" role="rowheader">{row.referenceCode}<span className="block text-xs font-normal text-muted">{bookingChannelLabel(row.bookingChannel)}</span></th>
            <td role="cell" data-label="Customer">{row.customer.firstName} {row.customer.lastName}</td>
            <td role="cell" data-label="Facility" data-field="facility">{row.items.map(item => item.facility.name).join(', ') || 'Unavailable'}</td>
            <td role="cell" data-label="Visit schedule" className="tabular-nums">
              <time className="block" dateTime={row.bookedStartAt.toISOString()}>{dateTimeText(row.bookedStartAt)}</time>
              <time className="block text-muted" dateTime={row.bookedEndAt.toISOString()}>{dateTimeText(row.bookedEndAt)}</time>
            </td>
            <td role="cell" data-label="Pax">{row.guestCount ?? '—'}</td>
            <td role="cell" data-label="Payment">{payment}</td>
            <td role="cell" data-label="Status"><BookingStatus status={row.reservationStatus} /></td>
            <td role="cell" data-field="action"><AdminRowAction id={`booking-details-${id}`} href={bookingDetailsUrl(filters, id)}
              prefetch={false} scroll={false} label={`View details for ${row.referenceCode}`} /></td>
          </tr>
        })}
      </tbody>
    </table>
  </div>
}
