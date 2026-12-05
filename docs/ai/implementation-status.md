# Implementation status

Reviewed on 2026-11-25 on `main` at `3da0c54`, with the Customer Next Visit and
Facilities card redesigns, Admin Payments workspace, Admin Customers,
Admin Settings, Admin Website, Admin Audit Log, Staff Management, and
Analytics & Reports in the working tree.

## Active — new-account Preview

- On 2026-12-02, `main` at `fec9825` matched GitHub
  `YshouX/angeland-kareta`. The checkout's origin was updated to that
  canonical URL.
- The isolated `angeland-kareta` Preview branch omits five unused Supabase draft
  files that referenced packages absent from the lockfile. The production
  build, lint, and 39 targeted tests passed. The original checkout retains the
  drafts and its app configuration.
- Installed the official Neon skills and the project-local OAuth MCP entry
  in the original checkout. Neon authentication and the new Singapore project
  still need confirmation. Link the chosen project with `--no-env-pull`
  to preserve the local environment files.
- Created `angeland/angeland-kareta` after team confirmation and linked the
  original checkout and the isolated Preview branch. The project uses
  Next.js, the frozen pnpm install, and `pnpm build`. The checked-in
  `vercel.json` selects `sin1`. The requested permanent hostname already
  serves a deployment outside the team's visible projects.
- Verified the new GitHub credentials and AWS Singapore Neon project.
  Configure Preview credentials and verify the assigned hostname before
  testing OAuth. See the [deployment guide](../architecture/deployment.md).

## Production release on 2026-12-03

- Released `8532702` to [Tara Kareta](https://angeland-kareta-tau.vercel.app), from
  the current `main` branch, with Vercel Functions in Singapore. The build
  generated the Prisma client explicitly after the Git-triggered build
  failed because the generated client was missing.
- Verified the live `angeland_demo` database on the Singapore Neon
  production branch by matching published photo checksums. Created the
  `angeland-release-8532702-recovery` branch before applying the PSGC
  catalog and Customer notification receipts, in that order. Verified
  1,642 catalog entries. Existing analytics triggers were already installed.
- The exact Preview passed Chrome checks for Customer and Administrator
  sign-in, profile origin search and saving, and live notifications with
  persistent reads. A committed Pax change refreshed all three Analytics
  views. The updated CSV and Chrome print PDF also passed. Production Chrome
  checked the public landing page, cover photo, mobile origin search, and
  protected-route redirects. The user confirmed that both live portals opened.
- TypeScript, targeted lint, 89 tests, and the frozen pnpm production build
  passed. The production checks found no HTTP 5xx responses. PostgreSQL
  logged SSL-mode compatibility warnings.

## Live Customer and Administrator notifications

- Implemented a shared notification dropdown and phone sheet in the
  active C:/angeland-kareta checkout. Customer notices use owned booking,
  request, and payment records with a new per-Customer receipt table. The
  Administrator and Staff retain the existing permission-scoped feed.
- Chrome and disposable PostgreSQL verified both roles across 16 viewport
  widths, live updates with both panels open and closed, catch-up after a
  listener disconnect, cross-account isolation, and individual and full-feed
  read persistence. A real Cash booking and change request appeared live;
  the Customer followed the payment and request links. Loading, error, and
  Retry were verified.
- An isolated Vercel Preview passed its build and streamed a committed
  Singapore Neon booking to both authenticated feeds. TypeScript, targeted
  ESLint, and 53 Vitest tests passed. The production release above records
  completion of the Customer read-state migration.

## Previous capstone Preview

- Baseline `main` at `592c4a7`. The deployment changes add Singapore function
  routing and PostgreSQL storage for Website and Facility photo bytes.
  Local production build and the 42 targeted tests passed on 2026-11-30.
- In signed-out Chrome, the published Website replacement and Facility cover
  served identical bytes and dimensions from a second app process using the
  disposable database. The broader existing Facilities browser test reached
  public publication on rerun and failed at gallery focus restoration.
- Initialized the dedicated `angeland_demo` database in the existing AWS
  Singapore Neon project on the `production` branch from the committed SQL.
  Verified `btree_gist`, the media table, 278 constraints, 21 application
  functions, 36 triggers, 14 facilities, and one synthetic Administrator.
  Customer, reservation, and uploaded-media records were empty after setup.
- The user selected the `yshouishida` Vercel account and existing
  `yshou/angeland-kareta` project. The repository remote is
  `yshouishida/angeland-kareta`. Verify CLI sign-in, the project link, Preview
  environment settings, and availability of `angeland-kareta.vercel.app`
  in the authorized scope.
- Prepared `869f939` in `artifacts/tara-capstone-preview-repo` and exported it
  to `artifacts/tara-capstone-preview-source`. A frozen install and production
  build passed with a compile-only database URL. The earlier `angeland` team
  deployment used a different account. The fresh export for `yshou` is outside
  the Git worktree and has no Vercel link. Its path is in the ignored
  `artifacts/tara-vercel-yshou-source-path.txt`. Await `yshouishida` CLI sign-in,
  link the correct project, and deploy a Preview in `sin1`. Set `AUTH_URL`
  to its stable HTTPS origin and register `/api/auth/callback/google` on that
  host. Verify Google sign-up and sign-in, both photo uploads, and redeploy
  persistence before seeking Production approval. See
  [capstone deployment](../architecture/deployment.md).

### PayMongo test checkout

- Implemented QR Ph Hosted Checkout for one eligible Customer-owned booking
  on Vercel Preview with Neon `angeland_demo`. Payment confirmation uses a
  signed test webhook and a verified PayMongo session. A lost response or
  duplicate event leaves a single credited attempt.
- The focused payment unit tests and disposable PostgreSQL checkout and proof
  tests passed. Chrome with a stubbed provider passed all 16 project viewport
  widths, desktop checkout, mobile resume, and automatic confirmation from a
  signed webhook. The ₱500 fixture left exactly ₱1,500 outstanding. Type
  checking and linting passed. The broader staff permissions audit stopped
  at its existing reservation request review fixture.
- Hosted verification awaits a confirmed Preview origin, Preview secrets, an
  eligible demo booking, and a registered test webhook. The Vercel CLI is
  signed into a different account from the authorized `yshouishida` account.
  Confirm account capabilities before adding GCash. Use PayMongo’s simulator for QR Ph, or
  verify webhook delivery in Test Events if simulation is unavailable. See
  [PayMongo Preview setup](../modules/customer/payments.md#paymongo-qr-ph).

## Production database credential cutover prepared

- The active local checkout uses the restricted `angeland_workspace` login
  for `angeland_dev`. Before cutover, the base workspace setting connected
  to Neon QA as `neondb_owner`, and its local override used `postgres`.
- Disposable PostgreSQL verified the application grants with a separate login.
  The Neon maintenance connection to `angeland_demo` verified as
  `neondb_owner`. Vercel Production's effective role is unverified.
- The [production credential cutover](../architecture/deployment.md#production-database-credential-cutover)
  records staged rollout, rollback, and owner credential rotation. Next,
  validate the new role on an isolated Neon branch.

## Completed

- The `/sign-in` framing fix is in the working tree on `main` (`941e9aa`).
  A local production build passed 18 Playwright checks. Chrome blocked
  same-origin and cross-origin frames, completed Customer password sign-in,
  and verified the Google redirect and cancellation. Google account consent
  and hosted verification remain pending. Verify the final HTML headers on
  the next Vercel Preview. See [authentication](../architecture/authentication.md).

- Customer self-service booking now permits five accepted submissions per
  rolling hour and three pending bookings per account. The existing
  PostgreSQL customer lock protects both limits while retaining duplicate
  handling. The disposable PostgreSQL audit passed 18 checks, including both
  concurrent limits, payment rollback, Staff walk-ins, and availability.
  See [the booking rules](../modules/customer/reservations.md#submit-and-confirm-an-online-booking).

- Add and Edit Staff Role share one responsive form and permission review,
  with the existing animated checkmark on success. Edit still offers a
  10-second undo window. Eight Chrome checks on disposable PostgreSQL
  verified all 16 standard widths, short dialogs, keyboard focus, touch,
  reduced motion, saved grants, duplicate-name recovery, duplicate
  submission protection, and undo restoration, expiry, and competing edits.
  Vitest passed 184 tests with 21 opt-in tests skipped. TypeScript and scoped
  ESLint passed. See [Staff Management](../modules/admin/staff-management.md).

- Analytics & Reports explains empty arrival periods and plots recorded Pax
  for single-month ranges. Reports group the applied dates and filters beside
  the export actions, and printed tables repeat headings across pages. Chrome
  verified two Administrator sessions, delayed updates, reconnection, fallback,
  report exports, and layouts from 320 to 1920 px on disposable PostgreSQL.
  A Singapore Vercel Preview streamed an authenticated Neon change signal
  and all three views reflected the committed Pax change. The Preview used
  synthetic records and explicitly generated Prisma before its build.
  See [Analytics & Reports](../modules/admin/analytics.md).

- Sign-up, Google profile setup, and Edit Profile share a searchable city or
  municipality field. The September 2026 PSGC catalog has 1,642 entries and
  the SQL update preserves existing Customer origin IDs. Chrome verified
  sign-up with a test email stub, profile persistence, rejected IDs, keyboard
  and touch selection, and catalog cache reuse and expiry. The localhost
  development database has the full catalog. Apply the
  [catalog SQL](../architecture/database.md#customer-origin-catalog) to each
  existing database before deployment.

- Administrator sign-in shares the eight-attempt, 15-minute budget through
  PostgreSQL in its own scope. The opt-in server audit verified concurrent
  app processes, restart persistence, expiry, and reset after successful
  authentication. See [Administrator setup](../architecture/authentication.md#administrator-setup).

- Dashboard and Bookings open the shared, centered Walk-in Reservation dialog.
  It protects unsaved drafts, keeps step actions visible while content scrolls,
  and refreshes the current view after submission. Chrome verified both
  launch points, state preservation, focus, submission, and all four steps at
  320, 375, 425, 768, 1024, 1440, and 1920px.

- Admin and authorized Staff can create walk-in reservations from Dashboard
  and Bookings, reuse or register guests, and record payment against the
  shared booking and payment rules. Explicit check-in records arrivals
  separately. Chrome verified the six requested widths, payment and access
  rules, Dashboard, Customers, Availability, Payments, Analytics, and Audit
  Log, duplicate submissions, and concurrent online and walk-in submissions.
  The five online booking regressions also passed. The additive migration was
  verified on isolated PostgreSQL and must be applied to existing deployments. See
  [reception walk-in reservations](../modules/customer/reservations.md#reception-walk-in-reservations).

- Customer Payment History follows the supplied HTML for its centered details
  dialog, Outstanding Balances cards, and Transactions and Balances navigation.
  Both views show progress from verified payments and distinguish cash due
  from the full outstanding balance. Chrome verified the 16 standard widths,
  425px and short landscape, keyboard access, Cash, GCash and PayMongo states,
  payment proof access, ownership, and filtered navigation on isolated PostgreSQL.
- Customer Reservation Details follows the supplied responsive reference,
  including the visit schedule, booked rates, verified-payment progress and
  down-payment marker, linked transactions, and reservation timeline. Chrome
  verified all 16 standard widths plus 425px, ownership, payment states,
  keyboard navigation, and change, extension, and cancellation review
  workflows on isolated PostgreSQL. See
  [Customer reservation details](../modules/customer/reservations.md#customer-reservation-details).
- Customer Google OAuth routes incomplete profiles to onboarding with
  prefilled names and supports password-confirmed linking from Account.
  Chrome and isolated PostgreSQL with a simulated OAuth provider verified
  account creation, profile completion, returning sign-in, blocked accounts,
  cancellation, provider errors, and linking at mobile, tablet, and desktop
  widths. The local Google client credentials are unset. Live Google
  consent and token exchange remain to be verified after configuration.
  See [Google OAuth setup](../architecture/authentication.md#google-oauth).
- Public facility details now use the supplied modal design with a swipeable
  gallery, full-size photo viewing, and an always-visible booking action.
  Chrome verified all eight requested widths, all four facility categories,
  guest and signed-in booking, and publication of facility details, photo order,
  and cover selection on isolated PostgreSQL. The broader Facilities browser
  regression timed out opening the existing Admin photo-description editor.
- Redesigned the public landing page from the 12-page Tara Kareta reference.
  The page preserves managed branding, photos, facilities, maps, and contact
  details, and keeps booking behind sign-in. Chrome verified the eight
  requested widths, category controls, galleries, cost tables, disclosures,
  area maps, and Website and Facilities publication on isolated PostgreSQL.
  The Google Maps embed rendered with browser network access. The directions
  and map links use the existing resort coordinates.
- Admin and Staff payment details and reservation balances share a verified
  payment progress bar and a bounded, scrollable dialog. Chrome verified all
  four reference variants at 320, 375, 425, 768, 1024, 1440, and 1920px
  on isolated PostgreSQL. Tests covered cash collection, proof approval,
  pending-payment navigation, Staff permissions, and zero, partial, and
  full payment progress.
- Customer Facility Details shows the supported rates and visit hours with
  a direct Book Now link for eligible facilities. Catalog rate labels use
  the near-black text token. Chrome verified single and dual rate layouts
  at all 16 standard widths and date selection in the booking wizard.
- Customer booking uses a four-step progress row with connected circular
  indicators and a compact facility summary. Chrome verified the requested
  widths, mobile icon-only progress, dynamic facility covers and capacity,
  and retention of visit dates and payment choices across steps. Cash and
  e-wallet bookings and concurrent approval passed on isolated PostgreSQL.
- Customer Dashboard Next Visit uses cover fitting for managed photographs.
  Chrome verified square, portrait, and landscape images at all 16 standard
  widths plus 425px, including the Pax overlay and both dashboard actions.
- The Customer Dashboard pairs Next Visit with Outstanding Balance and
  Recent Reservations with Pending Requests in a 2:1 grid. Recent Payments
  spans the full width. Chrome checked the populated, empty, and loading
  layouts at 320, 768, 1024, and 1440px, including the expanded sidebar at
  1024px and keyboard card order at 320px.
- The Dashboard's Outstanding Balance links to the chosen booking's payment
  details. Pending Requests shows proposals, including extension checkout and
  duration. The centered Dashboard reservation preview
  shows the stored Manila schedule. Chrome verified scoped links, payment
  states, multiple request types, Day Tour and Overnight previews, and
  keyboard dismissal and focus return.
- Customer Facilities category tabs use a single swipeable row with icons and
  matching loading placeholders. Chrome verified all 16 standard widths and
  425px, native touch scrolling, keyboard selection, and deep-link restoration.
- Admin, Staff, and Customer share the Customer sidebar and page-title color
  through `--color-portal-green`. Chrome confirmed matching computed colors
  at all 16 standard widths, including collapsed navigation and mobile drawers.
- The public landing hero, park and facility galleries, and account access
  slideshow fill their photo frames while preserving saved crops. Logos,
  maps, and enlarged photos stay fully visible. Customer photo styles stay
  inside the portal so the sign-in slideshow keeps its height after logout.
  Chrome on isolated PostgreSQL verified five photo proportions at the 16
  standard widths and 425px, plus loading, missing photos, and live publication.
- Customer Facilities card covers, detail slides, and thumbnails fill
  centered 16:9 frames while preserving the saved crop. Chrome on isolated
  PostgreSQL verified all 16 standard widths, four photo proportions,
  placeholders, and arrow, keyboard, and touch gallery navigation. The
  Customer catalog and Admin-to-Customer gallery publication checks passed.
- Facilities and Website share a freeform crop workspace with eight resize
  handles, keyboard and touch controls, and a live preview. New photos start
  fully selected. Placement ratios are recommendations, and saving publishes
  the current selection directly from the original. Recropping opens the saved
  selection, and Reset Crop restores the whole source. Chrome on isolated
  PostgreSQL verified all 16 standard widths, full-image and custom saves,
  cancellation, replacement, and website and facility publication.
- Facilities and Website thumbnails fill their frames from the center.
  The shared **View photo** action shows the complete saved crop and restores
  focus to the photo menu on close. Chrome verified the four source
  proportions across all 16 standard widths, cover selection, ordering,
  upload and replacement, and preview sizing on phones, tablets, and desktops.
- Redesigned the Admin and Staff notification panel with a fixed header,
  segmented filters, compact status rows, and Philippine date groups.
  Chrome verified the panel across all 16 standard widths, including live
  delivery, record navigation, read receipts, and Staff permissions.
  Additional browser checks covered Manila midnight, sticky controls,
  long references, touch landscape, and larger text on a 320px screen.
  The size refinement caps the dropdown at 416 × 496px at standard text
  size. Chrome verified the shorter height for sparse lists, bell alignment,
  and internal scrolling on a short laptop viewport.
- Admin and Staff notifications use committed PostgreSQL events and per-account
  read receipts. Chrome on isolated PostgreSQL verified live bookings, all
  three request types, cash and proof review, balance settlement, record
  links, duplicate prevention, permissions, and persistent unread counts
  across separate sessions. The dropdown and sheet passed all 16 standard
  widths, including keyboard focus and reduced motion. The additive SQL was
  applied to local `angeland_dev` with existing record counts preserved.
- Customer Requests cards distinguish review outcomes from live booking
  statuses and highlight schedule changes against the recorded original.
  Chrome and isolated PostgreSQL verified all 16 standard widths plus
  425px, approved requests on pending bookings, rejected and pending
  requests, Day Tour and multi-night schedules, extension and cancellation
  workflows, missing history, empty states, and reservation ownership.
- Customers can edit or withdraw their pending requests. Chrome and
  isolated PostgreSQL covered all request types, stale Customer and Staff
  actions, invalid edits, responsive dialogs, and keyboard focus after
  withdrawal. Database comparisons confirmed that booking and payment rows
  matched their pre-test values. The migration preserved existing history
  on upgrade and was applied to local `angeland_dev`.
- Customer navigation uses a compact rail starting at 1024px and keeps the
  bottom bar through 1023px. Dashboard cards and tables respond to workspace
  width, with single-line headings, status badges, and row actions. Chrome
  verified the 18 standard and reported widths, keyboard sidebar controls,
  tooltip and focus behavior, and booking through rotation.
- Public Forgot Password now restores the browser-bound code step during the
  resend cooldown and keeps the verification form open through code entry.
  Chrome verified the masked address, paste, cooldown persistence, failed and
  expired codes, password validation, and reset followed by sign-in on
  isolated PostgreSQL with captured mail. Resend accepted the live recovery
  email and the test recipient confirmed receipt. Live reset and sign-in
  still need confirmation from the browser that requests the live code.
- Admin Dashboard Recent Reservations links to filtered Bookings and opens
  reservation details by ID. Chrome verified online and walk-in records,
  date and facility filters, and missing records on desktop, tablet, and mobile.
- Fixed the Customer Change Password dialog surface and viewport centering.
  Chrome verified the opaque ivory panel and backdrop at all 16 standard
  widths, keyboard focus with the sidebar collapsed, short-screen scrolling,
  and both password verification methods.
- Customer Account uses the full workspace and offers password changes with
  the current password or a session-bound email code. Chrome verified profile
  editing, the dialog at all 16 standard widths, local and Google provider
  combinations, session rotation, and public recovery with isolated test mail.
- Overnight arrival selection now defaults to noon checkout the next day.
  Later dates extend the same stay. Chrome verified keyboard, mouse, and
  touch selection, month and year rollover, pricing, and a restricted checkout
  on isolated PostgreSQL.
- Overnight availability now identifies arrival and checkout cells and
  explains valid checkout dates that are fully booked for a new arrival.
  For Amihan on December 29–30, 2026, read-only database checks found the
  blocking booking started December 31 at 6:00 AM. Chrome reproduced the
  old label and verified the corrected flow at 390 and 1440 px on isolated
  PostgreSQL. The audit covers checkout boundaries and stale submissions.
- Customer booking uses a live availability calendar for Day Tour and
  multi-night visits. Admin Availability manages dated resort- and facility-
  specific advisories and restrictions. Chrome verified cross-month pricing,
  live restriction and booking updates, consecutive stays, concurrent
  approval, and standard viewport widths on isolated PostgreSQL. The additive
  SQL was applied to `angeland_dev` with booking and payment counts preserved.
- Customer Facilities now books one facility in four steps and accepts flexible
  cash or e-wallet payments. Online bookings defer Pax and admission details
  to resort check-in. The SQL update was applied to local `angeland_dev` with
  reservation and payment counts preserved. Chrome on isolated PostgreSQL
  verified the four steps at all 16 standard widths, full payment below ₱500,
  proof review, actual cash collection, live updates, and overlap prevention.
- Redesigned [Admin Facility Details](../modules/admin/facilities.md) to fill
  the workspace, with adaptive details and rate cards, icon-based inclusions,
  and numbered gallery thumbnails. Chrome verified full width at all 16
  standard widths and passed the three Facilities workflows on isolated
  PostgreSQL, including photo editing and publication to both catalogs.
- Standardized Admin table row actions with a shared icon, tooltip, and compact
  action column. Audit Log keeps its recorded activity in the Action column.
  Chrome verified the affected tables at all 16 standard widths, keyboard and
  touch controls, confirmation dialogs, and view-only Staff permissions on
  isolated PostgreSQL.
- Bookings, Requests, and Availability use one authorized event stream and
  show filter-independent pending counts. Bookings defaults to List, with a
  saved Grid preference and shared reservation details. Chrome on isolated
  PostgreSQL verified live booking, payment eligibility, scheduling holds,
  request decisions, draft preservation, and all 16 responsive widths.
  The current event triggers were applied to the local development database.
- Redesigned Admin Reservations Bookings with full-width cards, visit and
  payment summaries, overlap warnings, and a required-reason rejection dialog.
  Chrome verified populated cards at all 16 standard widths, payment review,
  concurrent confirmation, rejection, and the customer notification on
  isolated PostgreSQL.
- Admin Website Branding can publish the website name through the existing
  copy settings. Chrome on isolated PostgreSQL verified validation, saving,
  live updates across the public, authentication, Admin, and Customer pages,
  and persistence after reload. The resort's official name stayed unchanged.
- Admin Facilities groups its filters and layout switcher in a compact card.
  Chrome verified every filter, retained List/Grid preference, and alignment
  across all 16 standard widths. Branding, public, authentication, and
  Customer layouts also passed at all 16 widths.
- Fixed Website and Facilities photo edits when the browser uses a different
  hostname from the Next.js server's internal URL. The origin regression tests
  and live session-guard checks passed on `localhost` and `127.0.0.1`.
  Authenticated publish verification requires an isolated Administrator session.
- Admin Availability uses the Customer Reservation History picker for
  [inclusive custom ranges](../modules/customer/reservations.md#admin-facility-scheduling-calendar).
  The timeline covers every selected date, and the picker reopens with the
  applied endpoints. Today returns to a single day. Chrome verified same-day,
  weekly, monthly, and cross-year selection, booking holds, matching
  Customer styling, and all 16 standard viewport widths using disposable PostgreSQL.
- Replaced Admin Reservations Availability with a [facility scheduling
  calendar](../modules/customer/reservations.md#admin-facility-scheduling-calendar).
  Day, Week, and Month views use recorded Philippine-time intervals. A mobile
  agenda and booking previews share the same schedule. PostgreSQL holds
  determine availability independently of the booking display filters.
  Verified 16 emulated widths, commit-driven updates, loading and retry, and
  the existing approval and overlap guard in Chrome with disposable PostgreSQL.
- Redesigned [Dashboard Next Visit](../modules/customer/portal.md#dashboard)
  with a full-bleed facility cover, Pax overlay, paired schedule, and matching
  skeleton. The existing reservation dialog and Facilities link remain the actions.
- Standardized Customer status badges across the dashboard, reservations,
  requests, payments, notifications, facilities, and account. The shared
  component and palette are documented in the
  [responsive design standard](../design/responsive-design.md#customer-status-badges).
- Redesigned the [Admin Facilities grid](../modules/admin/facilities.md#browsing-facilities)
  with edge-to-edge published covers, capacity and status overlays, compact
  rate panels, an outlined detail action, and catalog loading skeletons.
  Grid columns adapt to the workspace and sidebar.
- Fixed the Admin Dashboard and Analytics hydration mismatches by passing
  reporting-range labels from the server and rendering chart titles as single
  text values. Chrome reproduced the date spacing mismatch before the fix
  and verified both pages and custom range changes afterward.
- Fixed the PostgreSQL query-queue deprecation reproduced in Staff
  Management. The shared [Prisma adapter](../../src/lib/customer/prisma-pg.ts)
  serializes calls on each transaction's connection.
- Implemented [Analytics & Reports](../modules/admin/analytics.md) with three
  tabs, aggregate PostgreSQL queries, Manila date filters, four report
  previews, CSV exports, browser print/PDF, and commit-driven updates. The
  additive SQL was applied to local `angeland_dev` and eight triggers were
  verified with existing record counts preserved.
- Implemented [Staff Management](../modules/admin/staff-management.md) with
  account provisioning, temporary password setup, disable and enable flows,
  staff roles, and live activity. Staff use a scoped workspace with
  action-specific server and PostgreSQL authorization. The additive SQL was
  applied to local `angeland_dev` after checking preservation of existing
  accounts, reservations, and payments on disposable PostgreSQL.
- Redesigned [staff onboarding](../modules/admin/staff-management.md) with
  a grouped Add Staff form, temporary password generation, a Staff Details
  dialog with grouped grants and audit activity, and a first-sign-in page
  with a live password checklist.
- Fixed [staff sidebar grouping](../modules/admin/staff-management.md) so the
  first authorized group follows the logo without an extra divider. Verified
  six staff permission configurations, the Administrator sidebar, and 16
  responsive widths in 23 Chrome checks.
- Added an animated [role update confirmation](../modules/admin/staff-management.md)
  with a circular countdown and a 10-second database-enforced undo. Chrome
  verified ring and caption synchronization, the one-time checkmark animation,
  reduced motion, expiry, restoration, duplicate requests, concurrent edits,
  and live staff access. All 20 targeted browser checks passed across 16
  viewport widths.
- Stabilized the role confirmation panel with a 180 ms fade and reserved
  space for countdown and undo feedback. Chrome verified fixed dimensions
  from opening through expiry and restoration, including a wrapped role name,
  and focus returned to the role editor link.
- Implemented the read-only [Admin Audit Log](../modules/admin/audit-log.md)
  with server-side search and filters, Manila date ranges, pagination, safe
  details, and commit-driven updates that preserve older results and scroll.
  Added authentication and profile activity, payment decision details, and
  PostgreSQL role snapshots and Staff assignment auditing. Applied the
  additive migration to local `angeland_dev` after verifying preservation
  of existing history on a disposable database.
- Implemented [Admin Website](../modules/admin/website.md) for branding,
  landing copy, park galleries, area maps, and authentication slides. Reused
  the Facilities photo editor and PostgreSQL's published-media view. Verified
  publication, live page updates, access restrictions, auditing, restart
  persistence, and the loading skeleton against disposable PostgreSQL.
  Passed 18 Website Chrome checks across 16 widths, five Facilities and
  Settings regression checks, 104 automated tests, lint, types, Prisma
  validation, and the production build. Applied the incremental migration to
  local `angeland_dev` and verified its existing Settings and media records.
- Redesigned [Admin Settings](../modules/admin/settings.md) with full-width
  tabs, responsive forms, section-scoped publishing, unsaved-change prompts,
  live configuration readouts, and a repair for the public address encoding.
  The build, lint, type check, 101 automated tests, and 20 Chrome checks passed.
  Chrome covered 16 viewport widths, sidebar resizing, keyboard navigation,
  publishing and authorization. A disposable PostgreSQL run also verified
  attributed audit entries, UTF-8 persistence, and the loading skeleton.
- Added the Admin Customers directory, recent reservation details, and audited
  disable and enable actions. Disabling revokes the existing Customer sessions
  and Google handoffs. See [Admin Customers](../modules/admin/customers.md).
  Verified Chrome at 16 viewport widths, password sign-in, the local Google
  handoff, exact Reservation links, and preservation of the original
  reservation and payment records in disposable PostgreSQL. External Google
  consent was outside the local fixture.
- Added Transactions and Outstanding Balances to Admin Payments. The
  workspace uses the existing proof review, reservation balance, and
  audit services. Cash collection uses the reservation lock and a form
  reference to keep retries safe. See [payments](../modules/customer/payments.md).
  Verified the 16 standard viewport widths, proof access, payment decisions,
  cash retries, audit records, and Customer Payment History in Chrome against
  disposable PostgreSQL. The final focused browser run passed 19 checks.
- Redesigned Customer Facilities cards around the published 16:9 cover,
  overlaid Pax badge, and applicable rate tiles. The grid uses one to four
  columns based on the space beside the sidebar, with matching card skeletons.
  See [Customer Facilities](../modules/customer/portal.md#facilities-and-booking-preparation).
- Simplified Customer Facilities to category browsing. Facility details
  return to their category, and Customers select visit type and Pax during
  booking. Chrome verified the catalog at all 16 standard viewport widths.
  See [Customer Facilities](../modules/customer/portal.md#facilities-and-booking-preparation).
- Redesigned the Admin Bookings, Requests, and Availability tabs in the
  existing Admin shell. The shared workspace keeps server-side filtering and
  the existing review flows. See [reservations](../modules/customer/reservations.md).
- Removed the Reservations width caps and introduced content-aware skeletons
  for the queues, occupancy, request details, and facility images. The
  [loading state standard](../design/responsive-design.md#loading-state-standard--mandatory)
  applies to future UI work.
- Verified header alignment at all 16 standard viewport widths and both
  desktop sidebar states. Five Chrome checks passed against a disposable
  PostgreSQL database, including delayed filters, booking and payment
  decisions, overlap prevention, and request review. Also verified initial
  loading, occupancy retry, and photo frame sizing. The build, lint, type
  check, and 95 automated unit and component tests passed.
- Connected Customer Facilities, My Reservations, Payment History, and the
  Dashboard to [online bookings](../modules/customer/reservations.md#submit-and-confirm-an-online-booking).
  Admin payment decisions and booking approval are separate. Availability
  reads the confirmed occupancy ranges. The Customer bell shows decisions
  and rejection reasons from the database.
- Applied the booking migration to the configured local PostgreSQL schema.
  The migration rehearsal preserved a legacy booking, confirmed occupancy,
  payment, and active tourist category across repeated upgrades.
- Added the shared index, source map, context workflow, and focused feature
  documents. The responsive design standard remains the UI reference.
- Verified relative links and file-size limits. Shared docs are trackable,
  and local context files use ignored paths.
- Customer bottom navigation applies below 1024px. Admin and Customer use
  the shared logout confirmation.
- Admin Reservation Requests supports a shared queue, searchable decision
  history, availability previews, and confirmed decisions using the existing
  PostgreSQL workflow. See [reservation review](../modules/customer/reservations.md#requests-and-review).
- Admin Facilities manages facility details, effective rates, statuses, and
  published galleries. Public and Customer catalogs read the same inventory.
  See [Admin Facilities](../modules/admin/facilities.md) for media storage and
  database privileges.
- Admin Facilities offers a browser-persisted List and Grid preference.
  Both views use the same filters, published cover, rates, and detail links.
  Grid columns respond to the workspace width and sidebar state.
- Resolved the empty Facilities inventory by migrating the 14 confirmed public
  records and 20 rates into the standalone SQL initializer and current database.
  Admin, Public, Customer, and facility-aware sign-in now use PostgreSQL only.
- Admin Facility photographs support optional descriptions, original-backed
  16:9 cropping, replacements, automatic ordering with Undo, and independent
  cover selection. The catalog and gallery publication rules are documented in
  [Admin Facilities](../modules/admin/facilities.md#published-photographs).

## Remaining

- Existing deployments need the [Admin and Staff notification SQL](../../prisma/sql/admin-notifications.sql)
  before releasing the header bell. The deployment must stream server-sent
  events and support PostgreSQL LISTEN.
- Existing deployments need the [Analytics event SQL](../../prisma/sql/analytics-events.sql)
  for live refreshes in Analytics & Reports.
- Existing deployments need the [Staff Management migration](../../prisma/sql/staff-management.sql)
  after the Audit Log migration and before release.
- Existing deployments need the [Audit Log migration](../../prisma/sql/audit-log.sql)
  before the Audit Log workspace is released.
- The configured local app needs the resort's GCash or Maya details to offer
  manual wallet transfers. Browser verification uses an isolated test account.
- Existing deployments need the photo editor SQL migration before startup.
- The local Turbopack development log records React's conditional `use()`
  warning without a stack. Isolated Chrome runs on Next.js 16.4.6 and React
  19.3.0 passed Customer sign-in, Admin Facilities navigation, Settings
  publishing, overlapping route requests, and route changes during Fast
  Refresh without the warning. Capture the exact interaction and expanded
  browser stack before changing app code or dependencies.

## Relevant files

- [Index](index.md) routes agents to scope-specific context.
- [Codebase map](codebase-map.md) locates current implementation.
- [Context workflow](context-management.md) defines checkpoints and resume steps.

## Verification

- Next Visit fit all 16 standard widths in Chrome. Both actions and the empty
  state passed at 360, 390, 768, 1024, and 1440px. An isolated database fixture
  verified Manila schedule data, Confirmed and Checked In badges, missing cover,
  long values at 125% text size, the loading skeleton, and query-timeout recovery.
  ESLint, TypeScript, and all 118 unit tests passed. Screenshots used fallback
  fonts because Google Fonts was unreachable. Eight
  broader Customer checks timed out on the Account Notifications popover. A
  direct Account-only check reproduced the first-click issue and opened it on retry.
- The Admin Facilities grid passed seven Chrome workflows, including
  grid and list layouts across 16 viewport widths, persisted view and
  filters, database prices and badges, and photo editing and publication.
  A delayed PostgreSQL read verified the mobile and desktop card
  skeletons with reduced motion. TypeScript, ESLint, 117 automated tests,
  and the production build passed.
- The reporting hydration fix passed 18 Analytics and 19 Admin regression
  checks in Chrome across 16 viewport widths. TypeScript, ESLint, 117
  automated tests, and the production build passed.
- The PostgreSQL adapter fix passed 117 automated tests, TypeScript, ESLint,
  and the production build. All 17 Staff Management Chrome checks and the
  Analytics report and live-update checks passed on disposable PostgreSQL
  with the reported warning configured to fail the test.
- Analytics & Reports passed 17 Chrome checks across 16 viewport widths,
  including sidebar resizing, all report previews and CSV downloads, and
  a generated PDF. Disposable PostgreSQL checks covered date boundaries,
  multi-facility bookings, duplicate PayMongo references, extension
  payments, arrivals, distinct customers, utilization, access protection,
  skeletons with reduced motion, database error recovery, and commit-only
  refreshes. The reservation and payment browser regression passed all 19
  checks. Prisma validation, ESLint, TypeScript, 115 automated tests, and
  the production build passed.
- Staff Management passed 17 Chrome tests across 16 viewport widths. The
  account workflow verified first-sign-in activation, role changes, live
  scoped access, authenticated staff cash collection and reservation decisions,
  account disabling and re-enabling, password reset, and Audit Log attribution.
  The existing 19 reservation and payment browser checks and the Customer
  and Administrator sign-in regression passed. Prisma validation, ESLint,
  TypeScript, 110 automated tests, and the production build passed.
- The staff onboarding redesign passed 17 Chrome checks on disposable
  PostgreSQL. The dialogs fit across 16 viewport widths and the activation
  form was checked at four widths. The checks covered generated passwords,
  the 24-hour expiry, mandatory password replacement, role-scoped access,
  resets, and Audit Log links. TypeScript, ESLint, and 143 automated tests passed.
- Audit Log passed 17 Chrome checks across 16 viewport widths, and the
  reservation and payment regression passed 19 checks. Verified transaction
  rollback behavior, the reduced-motion skeleton, chronological pagination,
  filter combinations, payment review details, account authentication events,
  live updates, recovery after a database error, and denied Staff access on
  disposable PostgreSQL. The Website publishing regression verified that the
  shared listener still updates open website and authentication pages.
  Passed 108 automated tests, Prisma validation, ESLint, TypeScript, and the
  production build.
- Online booking passed a production-browser workflow covering itemized
  charges, cash receipt, wallet proof validation and privacy, rejection
  and resubmission, server-side payment gating, and competing approval
  attempts. The wizard and Admin bookings fit all 16 standard widths.
  Across the Admin, Customer, and booking suites, 49 Playwright checks
  passed in the regression run and two passed on targeted retest. Vitest
  passed 95 tests. Prisma validation, ESLint, TypeScript, and the production
  build passed.
- Verified source discovery for Dashboard, logout, tablet navigation,
  reservation rules, and payment review. The resume walkthrough confirmed
  the Git baseline and identified the pending verification step.
- The previous responsive and logout task recorded 75 Playwright checks,
  83 unit tests, successful ESLint and TypeScript checks, and a successful
  production build. This checkpoint carries those results from that task.
- Reservation review passed the authenticated Customer-to-Admin workflow, 16
  responsive Admin checks, and isolated browser checks for pagination, date
  moves, replacement rates, and a late walk-in conflict. Lint, TypeScript,
  87 unit tests, and the production build passed.
- Facilities passed 65 Chrome checks across the Admin workflow and catalog
  regressions. Admin list, editor, and gallery fit at all 16 standard widths.
  An isolated rate edit preserved historical reservation and payment
  snapshots. Lint, TypeScript, 87 unit tests, and the production build passed.
- Facility synchronization passed a fresh PostgreSQL import and repeat-seed
  check, Prisma validation, the isolated add/edit/rate/photo/status workflow,
  and live Admin/Public/Customer catalog checks at 320, 768, and 1440px.
  Vitest passed 90 tests; ESLint, TypeScript, and production build passed.
- The photo editor passed 37 facility and public Playwright checks and 16
  Customer responsive checks in Chrome emulation. The gallery and crop dialog
  fit all 16 standard widths. Fresh PostgreSQL initialization and legacy cover
  backfill passed, alongside 95 unit tests, Prisma validation, ESLint,
  TypeScript, and the production build.
- Applied the photo editor migration to the configured local development
  database after restoring and testing its schema separately. Verified the
  Admin Facilities list, facility details, and public photo reads against the
  migrated database and confirmed that the existing cover was preserved.
- All three Facilities Playwright workflows passed against the production
  build in Chrome. Both layouts fit all 16 standard widths. Browser checks
  covered sidebar changes, keyboard and touch controls, preference persistence,
  reduced motion, and the published grid cover. ESLint, TypeScript, and 95 unit
  tests passed.

## Next step

- Configure the resort wallet when its payment account is available.
  Apply the booking migration to other existing deployments before rollout.
