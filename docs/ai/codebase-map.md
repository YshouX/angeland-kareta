# Codebase map

Open the entry point for the task, then follow the relevant imports or named
symbols. Use `rg` within that feature before expanding the search.

## Customer portal

| Area | Entry point | Relevant implementation |
| --- | --- | --- |
| Dashboard | [Customer root page](<../../src/app/customer/(portal)/page.tsx>) | [Dashboard UI](../../src/components/customer/dashboard.tsx), [dashboard service](../../src/lib/customer/dashboard.ts) |
| Admin Customers | [Directory and details](../../src/app/admin/customers), [account status action](../../src/app/admin/customers/actions.ts) | [Directory and access service](../../src/lib/admin/customers.ts), [Customer session guard](../../src/lib/customer/identity.ts), [Customer-scoped Reservations](../../src/app/admin/reservations/booking-filters.ts) |
| Facilities and availability | [Facility routes](<../../src/app/customer/(portal)/facilities>) | [Catalog](../../src/components/customer/facility-catalog.tsx), [facility rates panel](../../src/components/customer/facility-rates.tsx), [facility queries](../../src/lib/customer/facilities.ts), [schedule helpers](../../src/lib/customer/facility-options.ts) |
| Online booking | [Booking route](<../../src/app/customer/(portal)/facilities/book>), [submit endpoint](../../src/app/api/customer/reservations/route.ts) | [Wizard](../../src/components/customer/reservation-booking-wizard.tsx), [availability, quote, and transaction](../../src/lib/customer/booking.ts), [booking contract](../../src/lib/customer/booking-options.ts) |
| Reservation lists and requests | [Reservation routes](<../../src/app/customer/(portal)/reservations>) | [Queries](../../src/lib/customer/reservations.ts), [eligibility and schedules](../../src/lib/customer/reservation-options.ts), [policy settings](../../src/lib/customer/reservation-policy.ts), [request submission](../../src/lib/customer/reservation-requests.ts) |
| Booking approval and availability | [Admin Bookings](../../src/app/admin/reservations), [facility calendar](../../src/app/admin/availability) | [Booking and cash decisions](../../src/lib/admin/reservation-booking.ts), [calendar queries](../../src/lib/admin/facility-schedule-data.ts), [commit updates](../../src/app/api/admin/availability/events/route.ts), [calendar browser checks](../../tests/responsive/availability-calendar.e2e.ts) |
| Reservation review | [Admin Requests tab](../../src/app/admin/reservation-requests) | [Queue and history](../../src/lib/admin/request-queue.ts), [availability](../../src/lib/admin/request-availability.ts), and [SQL review functions](../../db/angeland_db.sql) |
| Payments and manual verification | [Customer Payment History](<../../src/app/customer/(portal)/payments>), [Admin Transactions and Outstanding Balances](../../src/app/admin/payment-reviews) | [Admin queries](../../src/lib/admin/payments.ts), [Customer queries and collection plan](../../src/lib/customer/payments.ts), [proof decisions](../../src/lib/customer/payment-mutations.ts), [cash collection](../../src/lib/admin/reservation-booking.ts), [reservation totals](../../src/lib/customer/reservation-payment.ts) |
| PayMongo | [Webhook](../../src/app/api/paymongo/webhook/route.ts) | [Provider client](../../src/lib/customer/paymongo.ts), [checkout service](../../src/lib/customer/checkout-payments.ts) |
| Account | [Account route and action](<../../src/app/customer/(portal)/account>) | [Profile edit form](../../src/components/customer/account-profile-form.tsx), [account persistence](../../src/lib/customer/account.ts), [registration validation](../../src/lib/customer/profile.ts) |

## Shared UI and navigation

| Area | Source |
| --- | --- |
| Customer shell | [Guarded layout](<../../src/app/customer/(portal)/layout.tsx>), [shell](../../src/components/customer/shell.tsx), [responsive styles](../../src/app/customer/customer.css) |
| Admin shell | [Guarded layout](../../src/app/admin/layout.tsx), [shell](../../src/components/admin/admin-shell.tsx), [styles](../../src/app/admin/admin.css), [Admin tablet hook](../../src/lib/use-tablet-layout.ts) |
| Logout confirmation | [Shared confirmation](../../src/components/shared/logout-confirmation.tsx), [confirmation styles](../../src/components/shared/logout-confirmation.css), [AlertDialog primitive](../../src/components/ui/alert-dialog.tsx) |
| Theme and primitives | [Theme tokens](../../src/app/globals.css), [UI components](../../src/components/ui) |
| Responsive verification | [Playwright config](../../playwright.config.ts), [Customer navigation checks](../../tests/responsive/customer.e2e.ts), [logout checks](../../tests/responsive/logout.e2e.ts) |

## Authentication

- Shared sign-in, registration, and recovery use [Customer auth actions](../../src/app/customer/actions.ts)
  and the [auth UI](../../src/components/auth). Customer session checks are in
  [identity.ts](../../src/lib/customer/identity.ts).
- [Google setup](../../src/lib/customer/google.ts) registers the
  [Auth.js route](<../../src/app/api/auth/[...nextauth]/route.ts>).
  The [Google handoff](../../src/app/customer/google/route.ts) establishes the
  Customer session. [Challenges](../../src/lib/customer/challenge.ts) handle
  email codes and rate limits.
- [Admin auth](../../src/lib/admin/auth.ts) checks roles and sessions.
  [Admin actions](../../src/app/admin/actions.ts) include logout and account
  updates. Search `logoutCustomer` and `logoutAdministrator` for the two
  role-specific sign-out actions.

## Admin and public

- [Admin Facilities](../../src/app/admin/facilities), [facility and rate writes](../../src/lib/admin/facility-management.ts), and [photo publication](../../src/lib/admin/facility-media.ts).
- [Admin settings](../../src/app/admin/settings), [settings persistence and public reads](../../src/lib/admin/settings.ts), and [field validation](../../src/lib/admin/settings-fields.ts).
- [Admin Website](../../src/app/admin/website), [publication service](../../src/lib/admin/website.ts), [photo endpoints](../../src/app/api/admin/website/photos), and [public website reads](../../src/lib/public-website.ts).
- [Admin Audit Log](../../src/app/admin/audit-log), [guarded audit reads](../../src/lib/admin/audit-log.ts), [safe activity details](../../src/lib/admin/audit-details.ts), [authentication records](../../src/lib/admin/audit-auth.ts), and [live database events](../../src/lib/database-events.ts).
- [Staff Management](../../src/app/admin/staff-management), [account and role storage](../../src/lib/admin/staff-accounts.ts), [staff session and authorization](../../src/lib/admin/staff-auth.ts), [permission catalog](../../src/lib/admin/staff-permissions.ts), and [database checks](../../prisma/sql/staff-management.sql).
- [Admin and Staff notification bell](../../src/components/admin/admin-notifications.tsx), [permission-scoped feed](../../src/lib/admin/notifications.ts), [live endpoints](../../src/app/api/admin/notifications), and [notification SQL](../../prisma/sql/admin-notifications.sql).
- [Analytics & Reports](../../src/app/admin/analytics), [aggregate service](../../src/lib/admin/analytics.ts), [report data and CSV formatting](../../src/lib/admin/analytics-report.ts), and [commit notifications](../../prisma/sql/analytics-events.sql).
- [Admin Dashboard route](../../src/app/admin/page.tsx), [report SQL](../../src/lib/admin/report.ts),
  [report filters and Manila date helpers](../../src/lib/admin/report-filters.ts),
  and [Admin UI](../../src/components/admin).
- [Public landing route](../../src/app/page.tsx), [public components](../../src/components/public),
  [facility and resort-map content](../../src/data/facilities.ts), and
  [visitor information and rates](../../src/data/visitor-markup.ts).
- [Admin connection pool](../../src/lib/admin/database.ts),
  [Customer Prisma client](../../src/lib/customer/db.ts), and
  [Prisma configuration](../../prisma7.config.ts).
