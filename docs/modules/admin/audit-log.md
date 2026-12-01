# Admin Audit Log

Open **Administration → Audit Log** to review system activity. The workspace
shows 20 records per page, newest first. Search matches the actor, action,
activity ID, or related record reference. Date filters include both selected
days in Asia/Manila. Search, filters, pagination, and open details are reflected
in the URL.

## Recorded activity

- Authentication records successful sign-in, explicit logout, password resets,
  and rate-limited failed sign-in attempts. Failed credentials are labeled
  unverified. The attempted address, password, and session data are excluded.
- Customer registration, saved profile edits, and account access changes are
  attributed to the authenticated actor. Profile events include changed field
  names. Existing reservations and payments stay intact when an account is
  disabled.
- Reservation submission, decisions, request processing, payment submissions,
  cash collections, and payment reviews use their existing transactional audit
  records. A successfully recorded rejection decision has a Successful result.
  Failed sign-in and PayMongo payment failure have a Failed result.
- Facility edits capture available before-and-after fields and rate changes.
  Published content and photo placements use the existing database triggers.
  The list omits internal media asset writes that accompany placement changes.
- Staff sign-ins, significant operations, role changes, and account changes
  are recorded. The [staff directory](staff-management.md) links to activity
  by staff identifier. Direct role changes without a recorded editor are
  attributed to System. Backup and restore have no application workflow.

New records snapshot the effective role at insertion. Older entries without a
snapshot may show the actor's current role or an unverified role when it cannot
be established. Results that cannot be established from the operation appear
as Recorded. Details use an allowlist of fields and compare values when the
producer captured both snapshots. Raw payloads and credential fields are
excluded. Existing contact data in Settings history is summarized.

## Live delivery and access

The Administrator-only stream broadcasts an invalidation after PostgreSQL
commits an audit insert. It sends no audit payload. Visible first-page results
refresh with the current filters when the administrator is near the top and has
no detail panel open. Older results show **New activity available** while
preserving their page and scroll position. The event stream rechecks the
administrator session when reconnecting.

The UI and API only offer reads. Give the application role SELECT and INSERT
on the audit table, applicable sequence privileges, and the related record and
role reads. Reserve audit UPDATE and DELETE for database maintenance roles.
Live delivery requires a session-capable PostgreSQL connection. Serve the
event stream without proxy buffering.

## Database deployment

Apply the [incremental Audit Log migration](../../../prisma/sql/audit-log.sql)
to existing databases before deploying the workspace. It adds the role
snapshot, chronological index, and event and staff role triggers. Existing
records and their timestamps are preserved. The consolidated initializer
includes the same changes for fresh databases.

Regenerate the Prisma Client with `pnpm exec prisma generate --config prisma7.config.ts`.
