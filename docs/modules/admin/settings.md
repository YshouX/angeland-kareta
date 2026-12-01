# Admin settings

Use **Administration → Settings** to manage resort configuration. The page
uses the full Admin workspace and keeps the selected tab on refresh.

| Tab | Available settings |
| --- | --- |
| General | Edit the public resort name, description, address, phone, and email. |
| Reservations | Edit the public booking policy shown under Park Policies and in the booking wizard. The required online down payment and Manila visit hours show the values enforced by the booking workflow. |
| Payments | View current cash, manual e-wallet, and PayMongo configuration. Manage payment transactions from Admin Payments. |
| Account & Security | View the signed-in Administrator's name and email and open the existing account editor. |

## Storage and behavior

- The initialized `tblresort_settings` singleton is the source of truth.
  Public name and address appear in Getting Here and the footer. The footer
  uses the public description, phone, and email. Booking copy follows Park
  Policies. The Admin sidebar also reads the resort name.
- Reads of the public address repair the known misdecoded spelling of `Doña`.
  The next General save that changes a value persists the corrected address.
- Legacy null contact fields use the established public defaults. Clearing
  an optional field saves an empty string and hides that value on the site.
  Only enter information intended for public display.
- Older databases with an empty settings table use the public defaults
  until an Administrator publishes their first change.
- Save changes opens a review dialog and publishes only the edited tab. Cancel
  restores the loaded values. Dirty forms prompt on tab changes, Admin sidebar
  and account-menu navigation, and browser unload. A revision check protects a
  concurrent editor's changes. Reload and review the latest values if a
  revision conflict is reported.
- The existing audit trigger records before and after values and the
  authenticated Administrator. No-op saves create no audit event.
- Visit hours use the same definitions as Customer availability and booking.
  The online minimum is ₱500, capped at the rental total. Payment setup
  stays in deployment configuration. The Payments tab
  shows customer-facing wallet information and checkout availability.

## Database privileges and verification

The application role needs SELECT and INSERT on the singleton, UPDATE on its
six editable columns plus `updated_at` and `updated_by`, EXECUTE on
`angeland_require_admin`, and the existing audit trigger's INSERT and
identity sequence privileges. See [the base grants](../../architecture/database.md).

The Admin responsive suite reads settings with `RESPONSIVE_ADMIN_STATE`.
Set `RESPONSIVE_SETTINGS_WRITES=1` only on an isolated test database to
exercise publication and restoration of the fixture values.
