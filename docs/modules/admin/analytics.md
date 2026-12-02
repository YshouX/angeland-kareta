# Admin Analytics & Reports

Open **Insights → Analytics & Reports**. Overview summarizes booking activity,
arrivals, collected payments, and facility use. Tourist Analytics shows
visitor trends and aggregate customer demographics. Reports previews four
report types using the active dates and filters. Each preview identifies its
date basis, date range, and applied filters next to its title and actions.
**Download CSV** exports the same tables with machine-readable values.
**Print / Save PDF** opens the browser print dialog with the report title,
filters, and tables, including repeated table headers across pages.

Tourist Analytics explains when no recorded arrivals match the current
selection. When there are arrivals, monthly totals are available even when
the period covers only one month. Unavailable age and admission breakdowns
have their own messages.

## Date ranges and filters

All dates and times use Asia/Manila. User-selected dates are inclusive.
Today is the current local date. The 7-day and 30-day presets include today.
This Month includes the full calendar month. A custom range may span up to
three years. Trend charts use daily buckets up to 14 days, seven-day buckets
starting on the first selected date up to 90 days, and calendar months for
longer periods. The previous period contains the same number of days and
ends the day before the selected range begins. Percentage changes appear
when the comparison period has a nonzero baseline. Utilization compares
percentage points when both periods have eligible hours.

Visit type, booking channel, and facility category persist in the URL and
apply across the three tabs. A category matches reservations containing at
least one applicable facility. The reservation, its party, and its related
payments are counted once even when it contains several facilities. For
utilization, the category restricts the inventory and only matching visits
contribute occupied hours. A booking channel filter restricts the occupied
hours while keeping the same eligible inventory.

Visit type comes from the recorded rental unit. For legacy bookings without
a single recorded type, an exact match to the original standard schedule
can establish it. Other visits remain unrecorded.

## Metric definitions

| Measure | Calculation and date basis |
| --- | --- |
| Total reservations and reservation report | Each reservation is counted once by its creation date. Status charts show the current outcomes of reservations created in each bucket, including nonblocking statuses. |
| Tourist arrivals | Sum of recorded party sizes in Pax using the check-in timestamp. For completed visits with no recorded check-in, use the scheduled start. Future timestamps are excluded. The metric represents recorded reservation parties since individual gate entries are unavailable. |
| Unique and returning customers | Count distinct customers with a qualifying visit. A returning customer has a recorded arrival before the selected start, regardless of channel, facility, or visit type. The retention chart counts each customer once, in the bucket of their first qualifying visit in the selected range. |
| Customer origins | Use the recorded reservation location on each customer's latest qualifying visit, breaking timestamp ties by reservation ID. Labels include the city or municipality and province. Missing information is grouped as Unrecorded origin. |
| Customer ages and admission categories | Age is the booking customer's age on their first qualifying visit in the period. Guest admission categories use the booking's recorded party breakdown when it reconciles with the recorded Pax. Unclassified guests are shown separately. Customer profile ages are never applied to the whole party. |
| Verified revenue | Sum dated verified payment records by payment date, including direct and extension payments. Repeated verified PayMongo references in the same currency count once. Keep currencies separate. This measures collected payments, separate from charges or net accounting revenue. |
| Outstanding balances | Use the Payments ledger to calculate known balances on payable reservations whose scheduled starts fall in the selected range. The current ledger includes approved extension charges and eligible verified payments across payment dates. Separately count reservations whose balance cannot be calculated. |
| Facility utilization | Divide booked hours by eligible hours. Active facilities contribute standard Day Tour and Overnight windows with a rate in effect at the start of the window. Overlapping windows are counted once. Confirmed, checked-in, and completed booked intervals contribute only their overlap with eligible hours, using a half-open interval. Booking frequency counts each matching reservation once per facility. Overall utilization is weighted by eligible hours. Current facility status applies to the entire calculation because historical maintenance and operational periods are unavailable. |

## Access, updates, and deployment

The page, data service, and event stream require an authorized Administrator.
Only aggregates go to the analytics interface, and CSV is generated from the
same report preview data. Report reads run in a repeatable-read transaction.

Existing installations need the additive [analytics event SQL](../../../prisma/sql/analytics-events.sql).
It installs transaction-bound PostgreSQL notifications on source records and
does not alter existing rows or Prisma models. New installations get these
triggers from [the database initializer](../../../db/angeland_db.sql). The
shared server listener sends a change signal after commits. The browser
coalesces signals and refreshes the visible route one request at a time,
keeping the selected tab, report, dates, filters, scroll position, and
displayed results during a background update. A database-ready signal
reconciles the current view on connection and reconnection. A visible page
checks every 30 seconds while disconnected. Hidden tabs defer refreshes
until visible.

Use a direct PostgreSQL connection for LISTEN. On Vercel, the event function
has a 60-second execution budget and closes its stream after 50 seconds
so the browser can reconnect normally. A successful connection alone
does not verify that the database triggers have been applied.
