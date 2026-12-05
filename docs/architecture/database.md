# PostgreSQL and Prisma

[angeland_db.sql](../../db/angeland_db.sql) is the standalone initializer and
owns PostgreSQL-specific behavior. [schema.prisma](../../prisma/schema.prisma)
maps the structures used by Prisma Client. The initializer includes the
reservation overlap constraint, functions, triggers, public-media view, the
nationwide Customer origin catalog, resort settings, map placements, and Administrator
role.

## Initialize or upgrade

Use PostgreSQL 15 or newer with `btree_gist` available. Create a fresh UTF-8
database, then run the initializer as one transaction.

```sh
psql -X -v ON_ERROR_STOP=1 -d angeland -f db/angeland_db.sql
```

In pgAdmin 4, open the new database's **Query Tool**, open the same file, and
use **Execute script**. Check **Messages** for successful completion.

For an existing installation, compare a restored backup and use a reviewed
incremental migration for verified differences. The initializer refuses an
existing Reserba Angeland schema. Preserve PostgreSQL objects such as checks,
exclusion constraints, triggers, functions, and views in migration review.
The initializer includes the 14 confirmed public facilities and their 20
effective Day Tour/Overnight rates. Its facility seed is guarded by an empty
inventory check so it does not overwrite an existing managed catalog. Provision
user accounts separately after initialization. Facility-specific photographs
are not seeded because the confirmed legacy catalog did not contain actual
facility image assets.

Hosted Website and Facility uploads need `tblpublic_media_objects`. It is
included in the initializer. Apply [public-media-storage.sql](../../prisma/sql/public-media-storage.sql)
to an initialized database before enabling the PostgreSQL media backend.
Grant the application's database role SELECT and INSERT on that table.
See [capstone deployment](deployment.md) for Neon and Vercel configuration.

Existing databases need [reservation-booking.sql](../../prisma/sql/reservation-booking.sql)
before running the online booking code. It adds the nullable charge snapshot
and customer-scoped submission key, a rejected reservation status, and a
trigger that voids pending cash on terminal decisions. It seeds an active
online tourist category only when no active category exists. Historical
reservations, recorded payment amounts, and the overlap constraint are retained.
Apply [facility-only-booking.sql](../../prisma/sql/facility-only-booking.sql)
after that script to allow new online reservations to defer guest counts and
tourist classification. It also installs customer-scoped booking notifications.
The SQL initializer includes both sets of changes.
Apply [facility-availability.sql](../../prisma/sql/facility-availability.sql)
to add dated visit conditions and commit notifications for inventory, rates,
and booking holds. The consolidated initializer includes it. New overnight
bookings store the booked night count in the existing charge snapshot.

Apply [walk-in-booking.sql](../../prisma/sql/walk-in-booking.sql) to an existing
database before using Admin or Staff walk-in reservations. It permits customer
records without an online user and adds the Walk-in visitor category. The
existing customer account foreign key and uniqueness rule still protect linked
accounts. The initializer includes both changes for new databases.

Apply [admin-notifications.sql](../../prisma/sql/admin-notifications.sql)
to an existing database before deploying the Admin and Staff notification
bell. The script can be rerun and brings existing pending work into the feed.
The consolidated initializer already includes it. Events and read receipts
reference existing records. The application role needs SELECT and INSERT on
both notification tables and USAGE on the notification identity sequence.
The application needs a PostgreSQL connection that supports LISTEN and a host
or proxy that streams server-sent events without buffering.

Apply [reservation-request-lifecycle.sql](../../prisma/sql/reservation-request-lifecycle.sql)
after the customer booking and admin notifications scripts on existing
databases. It adds a request revision to each request table and allows the
Withdrawn state without overwriting review history. Existing rows start at
revision zero. The initializer includes the same changes for new databases.

## Customer notification read state

Apply [customer-notification-reads.sql](../../prisma/sql/customer-notification-reads.sql)
to an existing database before deploying the Customer notification panel.
New databases receive the table from the consolidated initializer. The
application role needs SELECT and INSERT on the new table. The feed uses
existing Customer booking, request, and payment records. The existing
Customer booking channel carries scoped invalidations; a direct PostgreSQL
connection must support LISTEN. The browser refreshes the feed on reconnect
and uses a periodic refresh while disconnected.

## Customer origin catalog

The catalog includes 149 cities and 1,493 municipalities from the
[PSA September 2026 PSGC release](https://psa.gov.ph/classification/psgc),
including the BARMM Special Geographic Area. The jurisdiction is the
province when assigned and otherwise the region.

Apply [customer-origin-psgc.sql](../../prisma/sql/customer-origin-psgc.sql) to
each existing database before deploying the new location search. The same
catalog is bundled in the fresh database initializer. The script reuses
matching location IDs, inserts missing cities and municipalities, and
keeps retired rows and their existing references.

For a new PSGC release, check the names and codes against the official city
and municipality tables and update the catalog block in both SQL files.
The public catalog refreshes from PostgreSQL after an hour. Browser and
edge caches can retain a previously fetched list for up to five minutes.

## Connections and privileges

[The Admin pool](../../src/lib/admin/database.ts) uses `pg`. [The Customer
data layer](../../src/lib/customer/db.ts) uses Prisma and raw transactions
through the same pool. On an existing dependency install, regenerate the
client with `pnpm exec prisma generate --config prisma7.config.ts`.

Prisma 7 can issue relation reads concurrently within a single interactive
transaction. The [application adapter](../../src/lib/customer/prisma-pg.ts)
serializes calls on that transaction's PostgreSQL connection and lets each
transaction finish after its queued calls. Independent pooled queries still
run concurrently. Keep this compatibility code until the installed adapter
handles [the upstream issue](https://github.com/prisma/orm/issues/30925).

Set `DATABASE_URL` to a dedicated application login. The [application grants](../../prisma/sql/application-role.sql)
cover the tables, mutable columns, sequences, and routines used by the runtime.
The schema owner applies these grants after the schema is ready. Each schema
owner running future migrations must review grants for new objects.
See the [credential cutover](deployment.md#production-database-credential-cutover)
for provisioning, checks, and rollback.

A stolen runtime credential can read all rows on granted tables, including
Customer and Staff data, password hashes, booking and payment records, and
private proof images. It can perform the granted application writes directly,
including changing credentials, assigning application roles, updating booking
and payment statuses, and inserting audit rows. PostgreSQL login restrictions
and application ownership checks are separate boundaries.

Walk-in booking uses the existing reservation, payment, proof, status-history,
and audit grants. The application role also needs SELECT and INSERT on the
customer profile fields and USAGE on `tblcustomers_id_seq`. Recording check-in
uses UPDATE on `tblreservations.checked_in_at`, `reservation_status`, and
`updated_at`. Keep `angeland_require_permission` executable by the app role.

Additional grants are documented in [authentication](authentication.md),
[Customer account](../modules/customer/portal.md#account),
[reservations](../modules/customer/reservations.md#database-access), and
[payments](../modules/customer/payments.md#database-access).
