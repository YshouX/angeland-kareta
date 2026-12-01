# Admin Customers

Open **Customers** in the Admin sidebar to search and filter registered
profiles. The directory shows one row per Customer. Password sign-in is
identified by a password-provider row with a stored credential, and Google
sign-in by its linked provider row. A Customer with both providers appears
in both method filters.

## Profile and reservation history

Customer details show the recorded identity, contact information, origin,
email verification, registration date, and five recent reservations.
The schema does not record gender, emergency contacts, or last sign-in time.
The directory counts all reservations and uses the latest completed checkout,
falling back to the scheduled end for completed records without a checkout.
Payment status comes from the shared recorded-charge and verified-payment
calculation. Reservation links open the existing Admin Reservations page
scoped to that Customer.

## Account access

Disabling a Customer sets the existing user status to `inactive` and
revokes their Customer sessions and unused Google handoff tickets in the
same transaction. Enabling the account requires a fresh sign-in. Other
restricted states such as `pending` and `locked` remain under their own
workflows. Staff and Administrator accounts cannot be changed from Customers.
Reservation and payment records are retained.

The status change writes an audit event with the Administrator, time, target,
and optional reason. The application role needs column-level
`UPDATE(account_status, updated_at)` on `public.tblusers`, the existing
session deletion and audit insertion privileges, and `EXECUTE` on
`public.angeland_require_admin(bigint)`. See the
[authentication guide](../../architecture/authentication.md).
