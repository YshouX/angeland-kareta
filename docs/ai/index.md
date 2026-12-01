# Project knowledge index

Read [AGENTS.md](../../AGENTS.md) for operating instructions. Use this index to
find the smallest set of documents that answers the current task.

| Task | Start here | Open next when needed |
| --- | --- | --- |
| Orient in an unfamiliar module | [Project context](project-context.md) | [Codebase map](codebase-map.md) for routes and symbols |
| Resume an interrupted implementation | [Implementation status](implementation-status.md) | [Context workflow](context-management.md) for checkpoint rules |
| Change Customer Dashboard, Facilities, or My Account | [Customer portal](../modules/customer/portal.md) | [Codebase map](codebase-map.md#customer-portal) for the affected entry point |
| Manage facility inventory, rates, or photos | [Admin facilities](../modules/admin/facilities.md) | [Customer portal](../modules/customer/portal.md#facilities-and-booking-preparation) for availability and publication |
| Change navigation, a dialog, or another UI | [Responsive design standard](../design/responsive-design.md) | [Codebase map](codebase-map.md#shared-ui-and-navigation) and the [responsive UI skill](../../.agents/skills/responsive-ui/SKILL.md) |
| Change reservation eligibility, availability, or review | [Reservations and review](../modules/customer/reservations.md) | [Database](../architecture/database.md) when changing constraints, queries, or grants |
| Change a payment, checkout, or proof review | [Payments and verification](../modules/customer/payments.md) | [Database](../architecture/database.md) for writes or access and [reservations](../modules/customer/reservations.md) if eligibility or row locks change |
| Change sign-in, sessions, permissions, or logout behavior | [Authentication](../architecture/authentication.md) | [Codebase map](codebase-map.md#authentication) for route guards and action boundaries |
| Install, restore, or inspect PostgreSQL | [Database](../architecture/database.md) | The SQL initializer and Prisma models for exact definitions |
| Change Admin metrics or reports | [Analytics & Reports](../modules/admin/analytics.md) or [Dashboard reporting](../modules/admin/reporting.md) | [Codebase map](codebase-map.md#admin-and-public) for report queries and formatters |
| Change resort settings or public booking copy | [Admin settings](../modules/admin/settings.md) | [Database](../architecture/database.md) for deployment privileges |
| Manage website branding, presentation copy, or photos | [Admin Website](../modules/admin/website.md) | [Codebase map](codebase-map.md) for publishing and public reads |
| Review or record significant system activity | [Admin Audit Log](../modules/admin/audit-log.md) | [Codebase map](codebase-map.md) for readers, events and record producers |
| Provision Staff or delegate module access | [Staff Management](../modules/admin/staff-management.md) | [Authentication](../architecture/authentication.md) and [Codebase map](codebase-map.md) |
| Run development, build, or browser checks | [README](../../README.md) | The test config and the relevant test file |

## Ownership

- The context overview explains the architecture and its shared boundaries.
  The map locates code. Feature documents own behavioral and operational
  details. The design standard owns responsive UI rules.
- The handoff records what is active, finished, blocked, or pending
  verification. Use current source and confirmed requirements to resolve
  discrepancies.
- Read the relevant section before following another link. A linked document
  is available for that dependency when it matters to the task.
