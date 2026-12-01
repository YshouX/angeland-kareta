# Admin Dashboard reporting

Use the [Admin source map](../../ai/codebase-map.md#admin-and-public) for
the route, data query, filters, and formatting helpers. The reservation and
payment review queues are explained with the corresponding
[reservation](../customer/reservations.md) and [payment](../customer/payments.md)
workflows.

See [Analytics & Reports](analytics.md) for actual arrivals, payment-date
collections, facility utilization, and exportable reports. Those metrics
have their own documented date bases.

The Admin Dashboard and Analytics format reporting-range labels on the server.
The filter controls display that same label so browser date punctuation
cannot change it during hydration. SVG chart titles use one text value so the
server and browser render the same tooltip.

| Measure | Meaning |
| --- | --- |
| Booking Date | Filter on `created_at`. |
| Visit Date | Filter on scheduled start in Asia/Manila. Show the end date when it differs. Single-day trends use two-hour buckets. |
| Reservation list | Show stored statuses, label `checked_out` as Completed, and count a reservation with multiple items once. |
| Facility selector | Use actual facility IDs. Map recognized free-text facility types to display categories and keep other types selectable by facility. |
| Payments Received | Sum verified direct and extension payments for matching reservations across payment dates. Keep currency totals separate and decimal amounts precise. |
| Arrivals Today | Count recorded check-ins by their Philippine date. For completed legacy records without a check-in timestamp, use the recorded visit date. |
| Pending Requests | Include outstanding changes, cancellations, and extensions across all dates. Needs Attention also includes pending reservations and unverified payments. |
| Customer Origins | Count each matching Customer once, using the recorded origin on the latest matching reservation. Break timestamp ties by reservation ID. Show city or municipality and province; missing or blank origins are Unrecorded origin. |

Reporting can display nonblocking reservation statuses. Inventory still uses
the [database's booking availability rule](../customer/reservations.md#availability-and-schedules).

**View All** opens **Reservations → Bookings → All reservations** with the
Dashboard's date basis, range, status, and facility or facility category.
Each row's details link opens its reservation by ID, including walk-ins and
historical bookings. Closing the dialog returns to the filtered booking list.
Users with reservation creation access can open **Walk-in Reservation** from
the Dashboard or Bookings. The shared dialog keeps the current page and filters
in place. After saving, the page refreshes and shows the reservation reference
with a link to its details. Bookings can be filtered by Online or Walk-in
independently of the reservation status.

Set `PUBLIC_MEDIA_BASE_URL` to resolve the branding media storage keys. The
Admin layout falls back to the bundled logo when no published asset resolves.
