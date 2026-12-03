# Tara Kareta Preview

Start from a reviewed commit on the `angeland-kareta` branch. If the existing Vercel
project is linked to another repository, extract a clean archive of the
reviewed commit outside any Git worktree. Run `vercel deploy` from that export
and attach the commit SHA as deployment metadata. Link the archive to the
existing project and assign a stable Preview
alias with `vercel alias set`. Leave production in place until Preview
verification and approval. Use the checked-in pnpm lockfile. Generate Prisma explicitly before the Next.js
build so deploys that reuse Vercel’s dependency cache still have a client.

```text
pnpm exec prisma generate --config prisma7.config.ts && pnpm build
```

`vercel.json` sets the function region to `sin1` (Singapore).

## Neon setup

In the existing Neon project, confirm **AWS Asia Pacific 1 (Singapore)** and
create an empty UTF-8 database named `angeland_demo`. Select that database in
the SQL Editor or connect to it using the direct connection. Apply
[the consolidated initializer](../../db/angeland_db.sql) once as the database
owner. With `psql`, use `-X -v ON_ERROR_STOP=1 -f db/angeland_db.sql` with the
demo connection. The initializer installs `btree_gist`, constraints,
functions, triggers, catalog seeds, and managed media storage in one
transaction. For an existing schema from this checkout that predates the
media change, apply [the additive media migration](../../prisma/sql/public-media-storage.sql).
The app uses PostgreSQL `LISTEN`, which requires a direct connection. Keep
the existing Neon databases and the local database in place.

Follow [Administrator setup](authentication.md#administrator-setup) to provision
a synthetic admin identity. The initializer seeds the role. The demo user
also needs that role in `tblstaff_roles` and a `reserba-credentials` row in
`tblauth_accounts`. Use the stable provider account ID as the key in
`ADMIN_CREDENTIAL_HASHES`. Generate its hash with
`scripts/hash-admin-password.mjs` in a private shell and transfer it privately
to the Vercel secret field. Keep the demo admin and Google test Customer separate.

For the demo identity `preview-admin@example.test` with provider account ID
`tara-demo-admin`, this PowerShell command copies the JSON for Vercel to the
clipboard without printing the password or hash. Enter the password privately
at the prompt and paste the JSON into `ADMIN_CREDENTIAL_HASHES`.

```powershell
$demoPassword = Read-Host 'Demo Administrator password (at least 14 characters)' -AsSecureString
$demoPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($demoPassword)
try {
  $env:ADMIN_BOOTSTRAP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($demoPasswordPointer)
  $demoPasswordHash = node scripts/hash-admin-password.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Administrator password hashing failed' }
  @{ 'tara-demo-admin' = $demoPasswordHash } | ConvertTo-Json -Compress | Set-Clipboard
} finally {
  Remove-Item Env:ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  Remove-Variable demoPasswordHash -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($demoPasswordPointer)
  $demoPassword.Dispose()
}
```

## Vercel settings

Add the values in **Settings → Environment Variables** for **Preview**. For a
Git-based deploy, target `angeland-kareta`. A CLI deploy from an archive uses
the project's Preview variables. Configure Production separately after approval.

| Key | Purpose | Scope |
| --- | --- | --- |
| `DATABASE_URL` | Direct TLS connection to the intended Neon demo database | Preview and Production, configured separately |
| `AUTH_URL` | Canonical HTTPS origin for Auth.js and Google callbacks | Stable Preview alias now, approved public origin for Production |
| `AUTH_SECRET` | Auth.js cookie and handoff encryption key | Both, independent secrets |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google Web application OAuth client | Both for Google sign-in |
| `ADMIN_CREDENTIAL_HASHES` | JSON map of Administrator provider IDs to scrypt hashes | Both, separate demo credentials |
| `PUBLIC_MEDIA_STORAGE` | Optional explicit `postgres` setting. Vercel selects it automatically. | Both, optional |
| `CUSTOMER_CODE_SECRET`, `RESEND_API_KEY`, `CUSTOMER_EMAIL_FROM` | Existing email verification and password recovery | Both when those flows are enabled |
| `PAYMENT_WALLET_METHOD`, `PAYMENT_WALLET_NAME`, `PAYMENT_WALLET_ACCOUNT` | Existing manual wallet proof workflow | Both when an authorized demo wallet is configured |
| `PUBLIC_MEDIA_BASE_URL` | External URL prefix for legacy catalog assets | Both only if the catalog references that host |

Managed media on Vercel does not need `WEBSITE_MEDIA_DIR` or
`FACILITY_MEDIA_DIR`. The runtime uses `DATABASE_URL` directly.
`DIRECT_URL` is unused. To enable the optional QR Ph test checkout for one
demo booking, follow the [PayMongo Preview setup](../modules/customer/payments.md#paymongo-qr-ph).

Set `AUTH_URL` to the stable Preview origin without a trailing slash. Under
**Google Auth Platform → Clients → Web application**, add that origin
followed by `/api/auth/callback/google` as an Authorized redirect URI. Under
**Audience**, use External and allow the Google test account while the app
is in Testing. Testers may also need access through Vercel Deployment Protection.
For a CLI deployment, use `--env AUTH_URL=<stable-preview-origin>` on each
deploy unless a separate Preview value is already configured in Vercel.

## Release to the existing production site

Confirm the live Vercel deployment and its database before applying SQL.
Test the exact release commit against an isolated Neon database. Verify a
Neon recovery branch at a known WAL position before production changes.
For the PSGC and live notifications release, apply
[the PSGC catalog](../../prisma/sql/customer-origin-psgc.sql) first and
[the Customer read receipts table](../../prisma/sql/customer-notification-reads.sql)
second. Check for the 1,642 catalog entries and all installed analytics
triggers. Build with the existing Production environment and use
`--skip-domain` until the candidate passes checks against the migrated database.
Promote it to the existing domain and verify the intended commit, public
photos, sign-in, and production runtime logs. Keep the prior Vercel
deployment available for recovery while retaining newer database activity.

## Verify the Preview

Test Google onboarding, returning Google sign-in, and password-confirmed
account linking. Verify that the Google Customer lacks staff access. Publish
synthetic photos from Website and Facilities, check the public placements in
a signed-out session, and repeat after redeploying against the same demo database.

Uploads accept valid JPG, PNG, and WebP up to 4 MiB. On Vercel, the original
and published crop are stored separately in `tblpublic_media_objects`.
Publication checks control public delivery, and Administrator routes protect
the originals. Photo bytes count toward Neon project storage. Payment proofs
use their existing private storage and authorization.

The opt-in hosted media tests use a disposable local PostgreSQL database.

```powershell
$env:TARA_MEDIA_AUDIT='1'
pnpm.cmd test hosted-media.audit photo google auth
```
