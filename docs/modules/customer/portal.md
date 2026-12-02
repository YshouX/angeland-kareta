# Customer Dashboard, Facilities, and Account

Use the [Customer source map](../../ai/codebase-map.md#customer-portal) for
routes and services. For the shared shell, read the
[responsive design standard](../../design/responsive-design.md) and the
[navigation source map](../../ai/codebase-map.md#shared-ui-and-navigation).

## Dashboard

- The Dashboard and its previews read the signed-in Customer's records.
  The next visit uses stored booking timestamps in Asia/Manila, including
  approved schedule changes.
- Next Visit shows the first booked facility's published cover with the reservation
  Pax count overlaid. The image fills a 16:9 frame above the details on phones
  and the full height of the left column on tablets and desktops. Display fitting
  preserves the saved image. Arrival and departure stay side by side, and the
  actions wrap when the content column is narrow.
  View Reservation opens the centered preview with the booking status, visit
  type, and stored arrival and departure times. Book a Visit opens Facilities.
  The dashboard skeleton reserves the cover, schedule, and action space while loading.
- The balance covers one reservation at a time and prefers the next visit
  when it has an unpaid amount. Only verified payments reduce the balance.
  Cash due and proof pending review appear separately, and View Payment Details
  opens the selected reservation's charges and payments section. An empty
  balance and an unavailable calculation have different messages.
  See [the payment balance rules](payments.md#balance-and-eligibility).
- At 68rem of usable Dashboard width, Next Visit and Outstanding Balance
  share the first row and Recent Reservations and Pending Requests share
  the second row. The left column takes two thirds of the available
  column space. Recent Payments spans both columns. Narrower workspaces
  stack cards in the same reading order, and recent records switch to their
  compact views when tables cannot fit. The loading skeleton uses the same
  grid and order.
- The request card compares the current visit and proposed schedule where
  applicable. More requests opens the other recent pending requests and
  links to the Requests tab.

## Notifications

The Customer bell shows unread booking submissions and decisions, change,
extension, and cancellation requests, and payment updates for the signed-in
Customer. Items use the current request or payment state and approved
Customer payment wording. A new decision is unread even when its earlier
pending state was read.

The bell shows a red unread count when there are unread items, including
while the panel is closed. Both the desktop dropdown and the mobile sheet
group items by Philippine date. The header and filters stay visible while
the list scrolls. Opening an item marks it read and opens its reservation,
request, or payment. Mark all as read covers the full feed, including
older pages. A read action affects only the signed-in Customer’s receipts.

The feed and read actions validate the Customer session and scope access to
the Customer’s records. Reads live in the Customer notification receipts
table. PostgreSQL sends a Customer-scoped refresh signal after a booking,
request, payment, or read commits. The bell also refreshes on reconnect
and when its tab becomes visible. See the [database setup](../../architecture/database.md#customer-notification-read-state).

## Facilities and booking preparation

Manage approved bookable units and prices in [Admin Facilities](../admin/facilities.md).
The Customer catalog and public landing page read the database for units,
rates, operational status, capacity, inclusions, resort access, and photos.

- Publish `day_tour` or `overnight` rates for each supported package.
  Quotes use the latest effective rate at check-in, with an exclusive
  `effective_to`, and retain the recorded currency.
- Publish images with `facility_photo` placements. Facility cards show the
  Admin-selected cover, and details use the saved gallery order. Card covers,
  detail slides, and thumbnails fill centered 16:9 frames while preserving the
  saved crop. Missing images show a placeholder. Admin uploads use the
  facility media directory. Configure `PUBLIC_MEDIA_BASE_URL` before building
  and starting the app so Next.js can optimize photos from the HTTPS media origin.
- Public booking links preserve the selected facility through the
  `?facility=<id>` sign-in flow. Customer Facility Details shows supported
  rates and visit hours, with a Book Now link for eligible facilities.
  Customers select dates and check availability in Visit Details. Submission
  rechecks availability within its write transaction. See
  [availability and schedules](reservations.md#availability-and-schedules).
- Customers browse categories in one row of icon tabs. Swipe when the row
  exceeds the available width or use the arrow keys to select a tab. The row
  brings the selected category into view. Switching categories updates the
  catalog URL without reloading the page. Facility details link back to the
  facility's category. Customers choose their visit type during booking.
- Catalog cards use the published 16:9 cover crop with the capacity overlaid.
  The grid adjusts to the space beside the sidebar. Cards list each supported
  visit type and omit decimal places for whole peso rates.
- Facility cards, details, and availability use the database-backed
  minimum/maximum Pax range. The sign-in selection resolves the active numeric
  facility ID from PostgreSQL instead of a hardcoded public catalog.

## Account

Profile editing uses the same fields as registration. Middle name and suffix
can be cleared. Sign-up, Google profile setup, and Edit Profile use the same
**City or municipality** search. Type at least two letters to see results
with their province or region. The server checks the chosen location ID
and existing profiles can retain their saved location. The shared cache
contains only the public catalog. See the
[catalog update procedure](../../architecture/database.md#customer-origin-catalog).
Personal Details and Sign-in and Security share the available
width on larger screens and stack on smaller screens. Password users can
choose **Change Password** from Account and verify with their current password
or an email code. The ivory dialog is centered in the viewport and scrolls
internally when space is limited. Google-only accounts show Google as the sign-in method.
Public **Forgot Password** remains available for customers who cannot sign in.

The database role needs column-level `UPDATE` for `first_name`,
`middle_name`, `last_name`, `suffix`, `contact_number`, `date_of_birth`,
`origin_location_id`, and `updated_at` on `tblcustomers`. A profile save
also updates the derived `tblusers.display_name` and `updated_at` in the same
transaction.
