# Reservations, availability, and review

Use [the reservation source map](../../ai/codebase-map.md#customer-portal)
for the Customer routes, eligibility policy, request submission, and the
Admin review queue. Use [payments](payments.md#balance-and-eligibility) when
changing reservation totals.

## Customer reservation details

**Customer Reservations → View Details** shows the booked schedule in
Philippine time, the facility cover and booking-time rate, and the status
history for the signed-in customer's reservation. The payment panel shows
itemized charges, the required down payment, and the verified balance.
The progress bar uses verified payments and marks the required down payment
when the original quote provides one. Unverified transactions remain visible
with their own statuses. **View Payment Details** jumps to the panel. The
individual transaction and filtered Payment History links open the existing
Customer Payments destinations.

## Submit and confirm an online booking

- **Customer Facilities → Book Now** opens four steps for the chosen facility.
  The progress indicator keeps step names available to assistive technology
  and shows icon-only progress on phones. Visit Details shows the chosen
  facility's cover and capacity above a live monthly availability calendar.
  Day Tour uses one date. Selecting an Overnight arrival sets checkout to
  noon the next day. Select a later date to extend the stay or use Clear dates
  to start over. The calendar checks the whole visit, including days in other
  months, and shows the estimated rental and advisories before Review Charges.
  Review Charges shows the applicable rental rate and visit duration. Payment
  collects the chosen amount and method. Review & Submit shows the schedule,
  payment summary, and policies before submission.
- The server snapshots the rate effective at arrival and the number of nights.
  The same nightly rate applies throughout the original stay. Approved
  extensions retain their own charges. Entrance fees
  and other applicable charges are payable at the resort. Submission checks
  the quote and availability again and saves the pending booking and payment
  in one transaction. The customer-scoped submission key makes retries
  idempotent. The same customer cannot submit a second pending booking for
  the same facility and visit window.
- A Customer can submit up to five self-service bookings per rolling hour
  and have up to three pending at once. Leaving Pending frees a slot, and
  the booking still counts toward the hourly limit until its creation time
  passes out of the window. Retrying an already accepted submission returns
  the original booking. The limits apply to Customer self-service bookings
  with a submission key.
- Apply [the facility-only booking SQL](../../../prisma/sql/facility-only-booking.sql)
  to existing databases before deploying. It preserves historical guest and
  admission data. Online facility bookings leave Pax and tourist category
  unset until the resort knows them. Record actual Pax in
  `tblreservations.guest_count` at check-in in the same transaction that
  records attendance. A future **Admin Reservations → Check In** action
  should also capture the actual admission breakdown in a check-in record
  and expose it to Tourist Analytics. The booking charge snapshot still
  represents the original quote. Until then, analytics excludes unknown
  counts and reports known Pax without category details as unrecorded.
- **Admin Reservations → Bookings** shows the approval queue. Staff verify
  the payment separately in **Admin Payments**. Confirmation checks the
  verified down payment, current facility eligibility, and occupancy again,
  then sets the booking to confirmed in the transaction that blocks inventory.
  Each card shows the customer, origin, facilities, Manila visit times, and
  payment summary. Authorized staff can open payment records by reservation
  reference. Overlap warnings identify the affected facilities and requested
  period. Pending bookings only offer decisions to users with permission,
  and confirmation stays disabled until payment and availability checks pass.
  Rejections require a reason in the confirmation dialog. The reason is saved
  in status history and Audit Log, and customers can read it in My Reservations,
  Payment History, and the notification bell. **Availability** opens the
  facility scheduling calendar.
- The Reservations workspace links Bookings, Requests, and Availability
  under one title. Bookings keeps Awaiting approval and Booking history
  separate. List is the default and opens the full reservation in a dialog.
  Grid shows the same results as cards and uses two columns when the
  workspace has room. The browser remembers the layout for both views.
  Reference search waits 300 ms and preserves the selected layout.
  The Bookings and Requests badges count pending work across all filters
  and display `99+` above 99. The three tabs use the existing Availability
  event stream for committed reservation, request, payment, and facility
  changes. Updates preserve the current URL and scroll position and wait
  for active decision or calendar edits to finish.
  Tabs and panels align with the Admin header in both sidebar states.
  The workspace keeps controls visible during filter updates and uses
  [content-specific loading skeletons](../../design/responsive-design.md#loading-state-standard--mandatory).
- Apply the current [analytics event triggers](../../../prisma/sql/analytics-events.sql)
  on existing databases so change and cancellation requests reach open
  Reservations tabs. The standalone initializer already includes them.

## Availability and schedules

- Visit dates use Asia/Manila. Day Tour runs from 6:00 AM to 5:00 PM.
  Overnight starts at 2:00 PM and ends at noon on the selected checkout date.
  The calendar shows availability for arrivals until the customer selects
  one. Later cells then show whether the entire stay through that checkout
  is available. Checkout and a later arrival can fall on the same date.
  Your Visit calls out valid checkout dates that are fully booked for new
  overnight arrivals. Use recorded dates for existing bookings and approved changes.
- Confirmed and checked-in visits block inventory across booking channels.
  Pending visits leave inventory open. PostgreSQL synchronizes
  `tblreservation_items.blocking_period` and prevents overlapping use of
  the same facility over `[booked_start_at, booked_end_at)`.
- Approval locks the booking and selected facility rows in ID order. A
  conflicting writer can still be caught by the database exclusion constraint.
  Handle SQLSTATE `23P01` as an availability conflict across booking channels.
- **Admin Reservations → Availability → Manage visit conditions** lets staff
  with facility-edit permission add, edit, and remove an advisory for a
  facility or the whole resort. Start and end dates are inclusive in Manila.
  Amber conditions stay bookable unless staff select **Restrict bookings for
  these dates**. The restriction applies to every visit that overlaps the
  affected dates, including checkout. Existing confirmed visits keep their
  holds. Submission, approval, and schedule changes recheck restrictions.
  Committed changes refresh both availability calendars automatically.

### Admin facility scheduling calendar

- **Reservations → Availability** defaults to a Monday–Sunday week. Day
  shows an hourly timeline and Month shows a scrollable schedule by date.
  The date picker shares the range selector used in Customer Reservation
  History. Pick a start and an end, then apply the inclusive range in
  Philippine time. A single date monitors one day. Custom ranges can span
  calendar years and use the existing Admin limit of 1,096 days. They scroll
  horizontally on the timeline, with an agenda date selector on mobile.
  Reopening the picker shows the applied selection. Today opens today's
  schedule, and Day, Week, and Month return to preset periods. The toolbar
  arrows shift a custom range by its length and presets by one period.
- A row represents one existing `tblfacilities` ID, grouped by facility
  category. Separate bookable units appear on separate rows when inventory
  records exist for those units. The calendar uses the facility's stored
  operational status and never splits one record based on its display name.
- Availability checks each supported standard visit window with a rate
  effective at check-in, using all overlapping PostgreSQL blocking ranges.
  Available means every eligible window is open, Partially Booked means
  some are open, and Fully Booked means every eligible window is held.
  For a multi-day range, a mix of open and held or unsupported dates is
  partial. Maintenance, inactive, and missing capacity or rates are shown
  separately. Past dates reflect scheduled occupancy under the current
  recorded states, rather than historical facility configuration or sales eligibility.
- Booking blocks use actual intervals, including approved extensions and
  visits spanning several days. Status and visit-type filters only change
  which blocks are displayed. The held-time bands and slot availability
  still include confirmed and checked-in reservations across channels.
  Booking previews open in a popover on the timeline and a dialog in the
  mobile agenda. Both link to the exact existing Admin booking record.
- The page and live event stream require `reservations.view`. The calendar
  reuses the commit-driven PostgreSQL notifications installed by
  [analytics-events.sql](../../../prisma/sql/analytics-events.sql) and included
  in the consolidated schema. Booking and facility changes refresh the period
  in place. Existing booking transactions and exclusion constraints continue
  to enforce inventory.

## Requests and review

- Pending online bookings with itemized charges can request date changes
  or cancellation before check-in. Guest mix or facility changes that
  affect a booked quote go through the resort. Legacy pending bookings retain
  Pax and facility change requests. The provisional confirmed defaults allow one date
  rebooking with 48 hours' notice and a visit within 30 days of the original
  booking date. Confirmed cancellation is handled by the resort unless
  enabled explicitly. Verify settings in [.env.example](../../../.env.example)
  and the policy module. Extensions use the published ₱100 hourly rate.
- Customer submission checks ownership and availability, locks the reservation
  against duplicate or concurrent requests, and preserves the approved
  booking while a request is pending.
- Customers can edit the proposed details of their own pending requests or
  withdraw them from the Requests tab. Editing uses the submission rules and
  keeps the same request pending. Withdrawal keeps the request in history
  as Withdrawn, including when the request asked to cancel the reservation.
  The reservation and payments are unaffected by either action. Customer
  writes and staff decisions share the reservation lock and check the
  request revision. A stale dialog refreshes the request and reports the
  conflict. Both customer actions are recorded in the audit log.
- The Customer Requests tab labels the request outcome and live booking
  status separately. An approved change can still have a pending booking.
  Schedule changes compare the original and requested periods and highlight
  changed dates or times. Day Tours show one date and a time range, overnight
  stays show both dates, and extensions compare check-out times. Approved
  changes use the existing audit snapshot. When no snapshot exists and the
  booking revision differs from the one recorded on the request, the card
  indicates that the original schedule is unavailable. The submitted reason
  and a link to the reservation appear below the request details.
- The schema stores optional replacement facilities on change requests and
  an optional extension reason. The Admin review uses
  `angeland_review_reservation_request` and
  `angeland_review_reservation_extension`. These functions verify the
  supplied actor's Admin role. Maintain capacity, pricing, refund, extension,
  and cancellation checks when changing review behavior.
- Open **Operations → Reservations → Requests** to review all three request
  types. The queue counts matching requests and distinguishes an empty queue
  from filters with zero matches. It supports pagination and deep links to
  decisions. References use the stored request ID prefixed with its type so
  IDs from different tables stay distinct.
- Request filters update the shared URL without a document reload. Status and
  type apply immediately, search waits 300 ms, and changing a filter returns
  to page one. The queue keeps server-side filtering and pagination.
- Review shows the current booking and proposed changes. Availability is
  checked against confirmed and checked-in inventory from every channel,
  then checked again under the reservation lock during approval. The existing
  exclusion constraint remains the final occupancy guard. Pending reservations
  still do not block inventory.
- Rejections require a reason. Change and cancellation decisions store reviewer,
  time, and reason on the request. Extension decisions use the existing audit
  entry for these details. Decisions appear in Customer Reservations.

## Database access

The app role needs read access to reservation items, facilities, rates,
payments, status history, change requests, and extensions. Submission needs
`EXECUTE` on `angeland_submit_reservation_request`, reservation row-lock
privileges through `UPDATE (updated_at)`, and the applicable inserts and
identity sequence access for requests and audit records. Reserve the review
functions and underlying write privileges for trusted server operations.
The trusted server role also needs to update request proposals, statuses,
and revisions in both request tables for customer edits and withdrawals.
The Admin queue reads relevant decision entries from `tblaudit_logs` and
reviewer names from `tblusers`. Booking creation also reads the customer and
tourist category records, locks customer and facility rows, and inserts into
`tblreservations`, `tblreservation_items`, and the payment tables. Booking
review updates `reservation_status`, `confirmed_at`, and `updated_at` and
inserts status-history and Audit Log rows. Grant identity sequence access for
new inserts and the column-level write grants required by locking and triggers.

For the authenticated browser workflow use `RESPONSIVE_ADMIN_STATE`,
`RESPONSIVE_CUSTOMER_STATE`, and `RESPONSIVE_REQUEST_WRITES=1` with an isolated
database. Set `RESPONSIVE_CHANGE_BOOKING`, `RESPONSIVE_EXTENSION_BOOKING`, and
`RESPONSIVE_CANCELLATION_BOOKING` to eligible Customer detail paths. The change
fixture must support changing the Pax count to one.
For the request-card layout check, also set
`RESPONSIVE_OVERNIGHT_REQUEST_KEY` to the prefixed ID of a pending multi-night
date change with standard overnight check-in and check-out times.
For the lifecycle check, set `RESPONSIVE_REQUEST_STAFF_STATE` to a Staff
session with Reservations View and Review Requests permission, and
`RESPONSIVE_EMPTY_CUSTOMER_STATE` to a second Customer session.
`RESPONSIVE_REQUEST_LIFECYCLE_FIXTURES` points to a JSON file with four
prefixed pending request IDs: `editRace` and `reviewRace` for change requests,
`withdrawCancellation` for a cancellation, and `editExtension` for an
extension. Use the values expected by the browser assertions below.
For the Reservation Details layout and payment checks, set
`RESPONSIVE_DETAIL_FIXTURES` to an isolated fixture file with `pending`,
`unpaid`, `partial`, `paid`, `rejected`, and `private` entries. Each entry
has an `id`, `ref`, and Customer details `path`. The pending entry also
needs the payment ID in `pending`. See the
[browser assertions](../../../tests/responsive/reservation-review.e2e.ts)
for the expected payment amounts and statuses.

For the booking browser workflow, use `RESPONSIVE_BOOKING_WRITES=1` with
the same isolated session fixtures, seeded facilities, the standard ₱500
deposit, and a test GCash account.

## Reception walk-in reservations

From the Admin or Staff Dashboard or Bookings, select **Walk-in Reservation**.
The dialog keeps the current page and filters and preserves the draft between
steps. Closing a changed draft asks for confirmation. Find a customer by name,
contact number, or account email, or select **New walk-in customer** and record
their name, phone, and origin. A walk-in customer needs no login.

Use the same Manila Day Tour or Overnight schedule and facility rates used
online. Reception can book today's visit while the scheduled period is open,
or choose a future visit. The quote covers the selected facility rental.
Entrance fees and other resort charges are collected separately. A reservation
with no verified payment remains pending. Cash received must be at least the
required ₱500 down payment or the full rental on smaller bookings, and cannot
exceed the total. Configured manual e-wallet proofs use the existing review
queue and leave the balance unchanged until verified. Authorized staff can
confirm a cash booking in the same transaction.

Pending bookings leave the facility available. A confirmed booking blocks the
same schedule for both channels. On the reservation details, **Check In** is
available to authorized personnel during the confirmed walk-in period. Use it
after the party arrives to record attendance and update arrival reports.

Run [the walk-in browser tests](../../../tests/responsive/walk-in-booking.e2e.ts)
on an isolated database with the standard rates and a test GCash configuration.
Set `RESPONSIVE_WALK_IN_WRITES=1` with `RESPONSIVE_ADMIN_STATE`,
`RESPONSIVE_CUSTOMER_STATE`, `RESPONSIVE_WALK_IN_STAFF_STATE`, and
`RESPONSIVE_WALK_IN_VIEWER_STATE`. The creating Staff role needs Dashboard
View, Reservations View, and Create walk-in reservations. The viewer needs
Dashboard and Reservations View. Name the existing test Customer Online
Walkin Test.
