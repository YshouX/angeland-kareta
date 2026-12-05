# Authentication and sessions

The shared sign-in entry provides Customer, Staff, and Administrator access.
Customer password sign-in uses the application actions. Auth.js registers the
Google provider, validates the OAuth exchange, and issues an encrypted
handoff cookie. The application uses its existing PostgreSQL tables to link
Google subjects to users and redeem single-use tickets for Customer sessions.
The other Customer workflows use Prisma with the PostgreSQL adapter. Auth.js
does not use a Prisma Adapter or store Google access or refresh tokens.

Signed-out `/sign-in` responses send `Content-Security-Policy: frame-ancestors 'none'`
and `X-Frame-Options: DENY`. Auth.js redirects to the same protected HTML response.

New Google users confirm their prefilled names and provide contact number,
date of birth, and origin before entering the Customer portal. The portal
uses initials for its avatar. Returning customers with a complete profile go
to the Dashboard. Customers with a password can link Google in
**Account → Sign-in and security → Link Google**. This requires the current
password and the same verified email from Google in the same Customer session.
An email match alone never links accounts. Linking is recorded in the Audit
Log and cannot grant Staff or Administrator access.

Customer, Staff, and Admin sessions store namespaced hashes of opaque tokens in
`tbluser_sessions` and use HttpOnly cookies. Role layouts and server
actions check authorization. Customer queries and mutations also verify
record ownership. The shared logout confirmation invokes the action for the
current role, which revokes the session and redirects to sign-in.
See the [authentication source map](../ai/codebase-map.md#authentication).

Staff use their own database password provider and a role-scoped workspace.
Temporary credentials require password setup before staff routes are available.
See [Admin Staff Management](../modules/admin/staff-management.md#account-setup).

Administrators can restrict Customer access from [Admin Customers](../modules/admin/customers.md#account-access).
Password and Google sign-in check the same active, verified Customer account.
Session creation and Google handoff issuance lock that account while
issuing a session or ticket, so disabling it can revoke existing Customer sessions
and unused handoffs before a later enable operation.

## Customer setup

1. Initialize the database and confirm the origin catalog in `tbllocations`.
   Both registration flows select an existing location ID.
2. Verify the database role can read Customer records and published media,
   create Customer users, profiles, credentials, and sessions, update
   credentials and permitted profile fields, and read and write auth
   challenge and rate-limit records.
3. Use independent `CUSTOMER_CODE_SECRET` and `AUTH_SECRET` values.
   Configure `RESEND_API_KEY` and `CUSTOMER_EMAIL_FROM` with a verified
   sender. Verification and recovery use single-use eight-digit codes with
   a 10-minute expiry. Check Resend delivery logs for delayed messages.
4. Configure Google OAuth using the steps below.

Remember me keeps a Customer session for up to 30 days. Ordinary sign-in
uses a browser-session cookie with an eight-hour server expiry. Password reset
revokes existing Customer sessions. In Account, a customer with a local
password can verify the current password or use an eight-digit code sent to
their registered email. The code is bound to the authenticated session and
the requesting browser. Account verification has a separate one-minute resend
limit and five sends per hour for the authenticated address. Each public or
authenticated challenge allows five verification attempts and expires after ten
minutes. A password reset or change invalidates any outstanding reset codes
for the address.

A successful in-Account change consumes verified email proof when used,
revokes old Customer sessions, starts a fresh eight-hour session in the
current browser, and sends an email alert. Customers are prompted to sign in
again if the browser cannot establish the replacement session. For production
operations, schedule retention cleanup of expired challenges, rate-limit
entries, and sessions.
Apply a gateway rate limit to sign-in and email sends.

### Google OAuth

1. In Google Auth Platform, configure Branding and the Audience. Use
   **External** for public Customers. While the app is in Testing, add the
   Google accounts authorized to test. Publish it when it is ready for
   public use and follow any review requirements shown in the console.
2. In **Clients**, create an OAuth client of type **Web application**. Use
   the corresponding origin and exact redirect URI for each environment.
   This server-side OAuth flow does not require an Authorized JavaScript
   origin. If one is configured, use the origin below without a path.

   | Environment | Origin and `AUTH_URL` | Authorized redirect URI |
   | --- | --- | --- |
   | Local development | `http://localhost:3000` | `http://localhost:3000/api/auth/callback/google` |
   | Production | `https://angeland-kareta-five.vercel.app` | `https://angeland-kareta-five.vercel.app/api/auth/callback/google` |

3. Set `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` to the OAuth client's
   values. Keep the existing `AUTH_SECRET` for Auth.js cookie encryption,
   set `AUTH_URL` to the environment's origin, and retain the configured
   `DATABASE_URL` for identity and session storage. Use a private local
   environment file and the Vercel Production environment settings.
   Keep OAuth secrets and callback query strings out of application and
   proxy logs.
4. Restart local development or redeploy production. Test new registration,
   returning sign-in, cancellation, and password-confirmed account linking
   using authorized Google accounts. A mismatched callback URL must be fixed
   in Google Cloud or `AUTH_URL`.

See the [Auth.js Google provider setup](https://authjs.dev/getting-started/providers/google)
and [Google OAuth client setup](https://developers.google.com/identity/protocols/oauth2/web-server).

### Public password recovery

Customer, Staff, and Administrator password sign-in allows 120 requests per
caller network and 12 per network and normalized email in 15 minutes. The
shared server action reserves both limits before looking up credentials or
hashing passwords. Public reset and registration
each allow 40 code requests per network in 15 minutes, plus a 60-second cooldown
per network and email. After checking eligibility, each action allows two sends
per network and email and five sends per recipient per hour. The network-wide
limits give shared Wi-Fi users room to use different accounts. The tighter
network-and-email limits prevent an outside caller from spending a target's
entire quota. All windows use PostgreSQL and apply across app instances.
Vercel deployments use the platform-provided caller address, with IPv6 addresses
grouped by /64. Keep Vercel's system environment variables exposed to the runtime.

The recovery page preserves the current step and resend countdown. Public reset
and registration acknowledge code requests without confirming eligibility or
delivery. Codes are bound to the requesting browser, so another browser cannot
replace an existing code. Provider rejections invalidate only the rejected code
and log the response status and a fixed reason.

For existing databases, coordinate activation of the new application version
with [the challenge key migration](../../prisma/sql/customer-auth-browser-challenges.sql).
The migration preserves existing rows. The old application expects the previous
key for code issuance, so apply the migration and activate the new deployment
in the same release window.
The Resend test sender `onboarding@resend.dev` can send real mail only to
the Resend account owner's address. To send to customers, verify a sending
domain in Resend and set `CUSTOMER_EMAIL_FROM` to an address on that domain.
Check the dashboard for sender restrictions, rejection, or delivery. See the
[Resend sender setup](https://resend.com/docs/dashboard/domains/introduction)
and [provider error guidance](https://resend.com/changelog/improved-logs-visibility).

## Administrator setup

Provision an active `tblusers` account with an `admin` or `administrator`
assignment through `tblstaff_roles`. Link one `tblauth_accounts` record with
provider `reserba-credentials` and a stable, unique provider account ID.
Authorization checks the role assignment on each protected request.

Store credential hashes in the deployment secret `ADMIN_CREDENTIAL_HASHES`,
a JSON object keyed by the provider account ID. Generate a hash in an
isolated shell by setting `ADMIN_BOOTSTRAP_PASSWORD` and running
`node scripts/hash-admin-password.mjs`. Clear the bootstrap password when
finished. Administrator password verification runs inside the shared sign-in
flow after both PostgreSQL limits have been reserved. Each caller network has
its own allowance, including for the same Administrator email. Failed and
throttled requests use the generic sign-in error. The existing rate-limit table
supports this change without a schema migration.

If migrating the earlier provisional Admin implementation, link authorized
operators to verified target users and transfer their scrypt hashes to the
secret store or provision new credentials. Preserve legacy records and
require sign-in after cutover. The header reads `tblusers.display_name`.

Use the variable names in [.env.example](../../.env.example) to configure the
environment. Keep deployment values and saved browser state private.
