---
name: responsive-ui
description: Audit, implement, and verify responsive layouts, navigation, forms, and styles in Reserba Angeland.
---

Read the [responsive design standard](../../../docs/design/responsive-design.md). Use it as the source of truth for breakpoints, accessibility, performance, and verification.

1. Inspect the routes, parent layout, shared UI, and theme before editing. Reproduce the issues at representative widths, including the smallest supported viewport.
2. Fix the component that causes the problem. Start with the mobile layout and reuse existing primitives. Keep form state and business logic shared as layouts change.
3. Exercise the affected workflows with the Playwright suite across the standard widths. Inspect representative screenshots, keyboard and touch access, scroll clearance, dialog bounds, and state retention.
4. Run type checking, linting, and relevant tests. Report the actual browser coverage, screenshots, and blocked checks.
