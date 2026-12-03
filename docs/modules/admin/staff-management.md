# Admin Staff Management

Open **Administration → Staff Management**. **Staff Accounts** lists accounts,
last sign-ins, and assigned roles. **View Details** shows the account status,
password setup status, contact information, and granted permissions grouped by
module. Manage the assigned role and account from the same dialog. **View Activity**
opens the staff member's Audit Log records. **Roles & Permissions** creates and
edits staff roles. The Administrator roles are reserved.

## Account setup

1. In **Roles & Permissions**, choose **Add Role**. Enter a name, choose the
   module access and actions, then select **Continue to review**. The review
   lists the selected grants. **Back to editing** keeps the draft. **Save role**
   creates the role. **Role added successfully** shows the saved role name,
   and **Back to roles** returns to the updated list. If the save fails, the
   review keeps the draft and shows the error. A role with no grants gives the
   staff member an empty workspace.
2. In **Add Staff**, enter the staff member's details and a unique sign-in
   email, choose a role, and enter a temporary password or select **Generate**.
   Reveal and copy it before submitting, then share it privately. The password
   must be at least 14 characters, is valid for 24 hours, and is stored as a
   scrypt hash.
3. Staff use the shared Sign In page. First sign-in permits password setup for
   up to 20 minutes. **Set your password** checks the 14-character minimum and
   whether both entries match. Staff choose a different password before using
   the workspace. Activation replaces the temporary credential and prior
   sessions, then opens the first module their role grants.

Use **Initiate Password Reset** to issue a new temporary credential. Disabling
an account, changing its sign-in email, or initiating a password reset revokes
sessions. Enabling an account permits a fresh sign-in. Historical reservations,
payments, and activity remain linked to the staff member.

## Access rules

| Module | Assignable capabilities |
| --- | --- |
| Dashboard | View aggregate operational summaries |
| Reservations | View bookings, requests, and availability. Separately grant booking decisions or request review. |
| Payments | View transactions and outstanding balances. Separately grant cash collection or proof verification. Proof access requires verification permission. |
| Customers | View the directory and customer details. |
| Facilities | View the catalog or also create and edit facilities, rates, and operational status. |

Staff can use only the modules and actions their roles grant. Each protected
request checks the current server session and role data. Delegated writes
verify the required capability inside the transaction. Changing an assigned
role replaces previous assignments after confirmation.

**Edit Permissions** opens the same form with the role's current name,
description, and grants. Select **Continue to review** to check the draft
before choosing **Save changes**. **Back to editing** retains the draft.

Both flows show an animated checkmark after saving and respect reduced-motion
preferences. After updating an existing role, the checkmark is surrounded by a
10-second undo countdown ring. **Undo Changes** restores the previous
permissions, name, and description. At expiry, the countdown text disappears
and Undo is disabled. **Done** stays available. The database rejects undo after
the deadline or after another edit to the same role. Updates and restorations
appear in the Audit Log and refresh access for assigned staff.

The sidebar shows only the modules the staff member can access and places
dividers between visible groups. After sign-in, staff land on their first
authorized module. Staff without module access see **No modules assigned** in
their workspace and can still sign out.

Staff Management, customer account access changes, the Audit Log, Website,
Settings, Analytics & Reports, and facility photo management require
Administrator access. **Create walk-in reservations** requires
`reservations.create` and `reservations.view`. Grant `payments.cash` to record
cash, `payments.review` to accept proof for review, and `reservations.decide` to
confirm bookings or record walk-in check-in. Each action also requires its
module's View permission. Clearing module access in the role form also clears
its dependent actions from the review and save.

Account operations and permission changes are audited in their transactions.
Sign-in and sign-out use the shared audit service. The staff directory and
workspace receive PostgreSQL change notifications after commits. The
notification payload contains no account, role, or credential data.

## Operational notifications

The header bell shows unread operational notifications for the Administrator
and each Staff account. Reservation access includes new online bookings and
change, extension, and cancellation requests. Payments access includes cash
requests, payments awaiting review, submitted proofs, and outstanding balances
on confirmed visits when no payment is already pending. A submitted proof
and its payment share a single notification.

The panel groups notices by Philippine calendar date under **Today**,
**Yesterday**, and **Earlier**, starting with the newest events. The heading,
unread count, **All** and **Unread** filters, **Mark all as read**, and close
button stay visible while the list scrolls. The 430px dropdown anchors to
the bell on larger screens and reaches up to 31rem tall. On phones, the
sheet uses inset margins and fits the available height.
The sage row and dot show unread status. Task badges show whether an
item needs approval, payment, verification, or has been reviewed. Verified
payments show a green check and **Payment verified**.

Open a notification to mark it read and go to the matching record. **Mark all
as read** covers all pages and updates your unread count across signed-in
sessions. After a disconnect, the bell refreshes as soon as the stream
reconnects. Reviews and
decisions update the separate **awaiting action** count for all authorized
sessions. Resolved balance reminders leave the feed. Booking, request, and
payment notices remain available under **All**.

## Database deployment

For existing databases, apply the [Audit Log migration](../../../prisma/sql/audit-log.sql)
before the [Staff Management migration](../../../prisma/sql/staff-management.sql).
The consolidated initializer includes both. Regenerate Prisma Client using
`pnpm exec prisma generate --config prisma7.config.ts`. Existing roles start
with zero delegated grants. Existing staff profiles without a Staff credential
can receive one through password reset. The application role needs access to
the existing role, staff, user, session, credential, and audit records,
including permission to execute the delegated authorization function.
