# Reserba Angeland

Next.js App Router frontend for Angeland Kareta Falls Nature Park. The migrated public site uses React, TypeScript, Tailwind CSS v4, and customized shadcn/ui controls.

The [documentation index](docs/ai/index.md) routes development work to focused
guides. The [codebase map](docs/ai/codebase-map.md) lists application entry
points. A returning agent can resume from [implementation status](docs/ai/implementation-status.md).

## Run and verify

Follow the [database setup guide](docs/architecture/database.md) and configure
the keys in [.env.example](.env.example). Set `DATABASE_URL` in `.env` before
installing dependencies so Prisma Client can be generated. For access to the
dev server from another device, set `DEV_ALLOWED_ORIGINS` in `.env.local` to a
comma-separated list of hostnames.

```sh
pnpm install
pnpm dev
pnpm test
pnpm build
```

## Responsive browser tests

Follow the [responsive design standard](docs/design/responsive-design.md)
when changing frontend code. Start the app with `pnpm dev`, then run the
Playwright suite alongside the existing unit tests.

```sh
pnpm exec playwright install chromium
pnpm test:responsive
```

The public checks run by default against `http://localhost:3000`. Set
`RESPONSIVE_BASE_URL` to use a separate running test instance.
Set `RESPONSIVE_USE_CHROME=1` to use installed Google Chrome.

For authenticated coverage, sign in with isolated test accounts and save
separate Playwright storage states outside the repository. The command below
captures the Customer state on Windows PowerShell.

```powershell
pnpm exec playwright codegen --save-storage "$env:TEMP/responsive-customer.json" http://localhost:3000/sign-in
```

Point `RESPONSIVE_CUSTOMER_STATE` and
`RESPONSIVE_ADMIN_STATE` at those files. Use disposable sessions and synthetic
records. Give the Customer at least one payment transaction. Storage state
contains cookies and should stay private.

The logout tests use `RESPONSIVE_CUSTOMER_LOGOUT_STATE` and
`RESPONSIVE_ADMIN_LOGOUT_STATE` for confirmation. Capture separate disposable
sessions for these variables, as confirmation revokes each session.

Set `RESPONSIVE_FACILITY_PATH` to a bookable test facility's detail path and
`RESPONSIVE_RESERVATION_PATH` to the signed-in customer's test reservation
path to cover those details. The booking check uses a future visit date and
stops at the existing preparation dialog. The suite reports skipped
authenticated checks when fixture details are unavailable. Representative
screenshots are written to `artifacts/responsive`.

## Operational guides

- [Database setup and service grants](docs/architecture/database.md)
- [Vercel and Neon capstone Preview](docs/architecture/deployment.md)
- [Customer and Administrator sign-in setup](docs/architecture/authentication.md)
- [Dashboard, Facilities, and Account](docs/modules/customer/portal.md)
- [Reservation policy and review](docs/modules/customer/reservations.md)
- [Payment setup and verification](docs/modules/customer/payments.md)
- [Admin Dashboard reporting](docs/modules/admin/reporting.md)
