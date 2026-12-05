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

## Production database credential cutover

Use the SQL-provisioned `angeland_app` login for the Vercel runtime. Keep
`neondb_owner` (or the reviewed schema owner) in the maintenance vault for
SQL migrations. The active local checkout uses `angeland_workspace` for
both Next.js and Prisma configuration. For local maintenance, open a separate
`psql` session as the local database owner and enter its password privately.

1. In Vercel `angeland/angeland-kareta`, record the deployment currently
   serving `https://angeland-kareta-tau.vercel.app` and confirm the direct Neon
   connection reaches `angeland_demo` on the intended branch. Record a Neon
   recovery point. Review active PostgreSQL sessions, linked Vercel projects,
   all environment scopes, older deployment URLs, CLI and CI migration jobs,
   and workspace and QA configuration for consumers of the old login. Include
   `angeland_photo_qa` in the review when it shares the Neon branch. Explicitly
   preserve necessary grants for existing consumers before removing inherited
   `PUBLIC` privileges. Inspect `\l+`, `\dn+`, and `\dp` privately. PostgreSQL
   logins exist across databases on a branch. For sibling databases that need
   isolation, coordinate removing `PUBLIC` database access and grant
   `CONNECT` to their named users before cutover.
2. On an isolated Neon test branch, open a direct `psql` connection as its
   schema owner. Confirm `SELECT current_database(), current_user, session_user;`
   and apply this procedure first on that branch. The PostgreSQL media table
   needs to exist when the app serves uploaded photos from the database.

   ```sql
   CREATE ROLE angeland_app LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
   \password angeland_app
   \i prisma/sql/application-role.sql
   ```

   Run `psql` with `-X -v ON_ERROR_STOP=1`. Use the password prompt and store
   the result privately. The Neon Console's default role grants include
   `neon_superuser`. Use SQL for this login. Connect with the app credential
   and check `current_user` plus `session_user`. As the owner, inspect
   `\du angeland_app`, `\dp public.*`, and `\df+ public.angeland_*` for direct
   and `PUBLIC` grants. Check that the account cannot create database or
   schema objects or read unrelated tables. Verify Customer and Staff sign-in,
   reservation submission and review, cash recording, private proof handling,
   event streams, and photo publication against the test branch.
   [Neon role management](https://neon.com/docs/manage/roles)
3. Repeat the reviewed SQL as the schema owner on Production `angeland_demo`.
   Save the direct TLS connection for `angeland_app` as the **Production**
   `DATABASE_URL` Secret under the linked Vercel project. Set the connection
   parameter `application_name=tara-production-app`. Keep the existing
   Production `AUTH_URL`. Use the same reviewed source revision as the current
   deployment for a credential-only redeploy. Stage it before assigning the
   public domain.

   ```powershell
   vercel deploy --prod --skip-domain --scope angeland
   ```

   Exercise the staged deployment through authorized access. On Neon, confirm
   that its connections use the new role while its pages and event stream are
   open.

   ```sql
   SELECT DISTINCT usename
   FROM pg_stat_activity
   WHERE datname = 'angeland_demo'
     AND application_name = 'tara-production-app';
   ```

   Promote the verified deployment and check the live public site,
   authentication, notifications, and Vercel logs for permission errors.
   [Vercel staged deployments](https://vercel.com/docs/cli/deploy)

   ```powershell
   $candidate = Read-Host 'Verified Vercel deployment URL or ID'
   vercel promote $candidate --scope angeland
   ```
4. If staging fails, leave the current domain assigned and fix the grants on
   the test branch. If a promoted build fails, redeploy the previous reviewed
   code with the restricted secret. During overlap only, an eligible previous
   deployment can be restored with `vercel rollback <prior-deployment> --scope
   angeland` if its embedded credential is still authorized and valid.
   Vercel restores the old deployment's environment with the build. After
   every consumer has moved, rotate the former workspace owner password and
   close any superseded owner sessions after checking their purpose. Keep a
   separate valid schema-owner login for maintenance. A schema owner that
   still owns database objects remains necessary.
   [Vercel rollback](https://vercel.com/docs/instant-rollback) · [Vercel secret rotation](https://vercel.com/docs/environment-variables/rotating-secrets)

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
