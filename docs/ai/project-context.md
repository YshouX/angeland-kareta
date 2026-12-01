# Project context

Reserba Angeland is a resort reservation and visitor analytics application
for Angeland Kareta Falls Nature Park. The public site provides visitor
information. The Customer portal covers profile management, a facility
catalog and booking preparation, existing reservations, and payments. The
Admin portal provides reporting and queues for payment proofs and reservation
requests.

Authorized staff can process walk-in reservations through the same bookings,
payments, and facility availability system.

## Application boundaries

- Next.js App Router with TypeScript and React. Pages and layouts live under
  `src/app`. Client components handle interactive UI. Route handlers and
  server actions handle trusted reads and writes.
- The guarded Customer layout is a route group under `/customer`. Admin has
  its own layout and session guard. Requests from UI controls still require
  server-side authorization and Customer record ownership checks.
- The Customer layer uses Prisma with a PostgreSQL pool shared with the Admin
  SQL services. Auth.js handles the Customer Google provider. Password sign-in
  and application sessions use the project's own server logic.
- Tailwind CSS v4, shared shadcn/ui primitives, and global theme tokens define
  the interface. Follow the [responsive design standard](../design/responsive-design.md)
  before editing frontend components.

## Working conventions

- `package.json` defines the dependency versions and pnpm commands. Use the
  [README](../../README.md) for setup and regression-test entry points.
- Display resort visit and reporting dates in Asia/Manila. Reuse shared date,
  filter, identity, and money helpers located in the [codebase map](codebase-map.md).
- Confirm the exact schema against the [SQL initializer](../../db/angeland_db.sql)
  and [Prisma schema](../../prisma/schema.prisma) before changing persistence.
  Database-enforced constraints remain part of the application contract.
- Use isolated databases or synthetic records for write-path verification.
  Repository context may name configuration keys and schema fields. Keep
  deployment values and private fixture contents in the environment.
