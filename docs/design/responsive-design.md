# Reserba Angeland responsive design standard

This standard applies to all frontend changes in the Customer, Admin, Staff,
authentication, and public interfaces. Inspect existing components, routes,
tokens, and responsive behavior before editing. Preserve the resort's visual
identity and reuse working layouts, shadcn/ui primitives, and icons.

## Breakpoints and layout

Use the existing Tailwind breakpoints and start with the smallest layout.
Choose columns based on usable content width, including space taken by
navigation, drawers, or adjacent panels. Document content-driven exceptions
near the component when a standard breakpoint would clip or crowd its content.

| Width | Tailwind | Typical layout |
| --- | --- | --- |
| 320–639px | Default | Mobile |
| 640–767px | `sm` | Large mobile |
| 768–1023px | `md` | Tablet portrait |
| 1024–1279px | `lg` | Tablet landscape or small laptop |
| 1280–1535px | `xl` | Laptop or desktop |
| 1536px and above | `2xl` | Large desktop |

| Component | Mobile | Tablet | Desktop |
| --- | --- | --- | --- |
| Dashboard cards | One column | Up to two columns | Two to four columns |
| Facility cards | One column, two if they fit on large mobile | Two columns | Three or four columns |
| Customer navigation | Compact header and floating bottom bar | Compact header and floating bottom bar through 1023px | Collapsible sidebar starting at 1024px |
| Forms | One column | One or two columns | Content-dependent |
| Reservation records | Stacked cards | Cards or compact table | Full table where it fits |
| Filters | Compact controls or bottom sheet | Popover or sheet | Inline controls |
| Dialogs | Bounded sheet or dialog | Centered dialog | Centered dialog |
| Booking summary | Sticky actions above navigation when space permits | Adaptive summary | Sticky side panel when it fits |
| Page padding | 16px | 24px | 24–32px |

## Customer workflows

- Keep branding, notifications, and account actions available in the compact
  header. Preserve Home, Facilities, Reservations, Payments, and Account in
  mobile navigation. Show a visible active state with `aria-current`.
  Keep Reservations elevated in the center and distinguish its permanent
  spotlight from the active route. Reserve bottom clearance through the top
  of the raised icon, including the device safe area.
  The sidebar defaults to a compact rail from 1024px through 1279px and
  expanded from 1280px. Remember the user's choice independently for the
  compact laptop range and larger screens.
  Keep the Book a Visit path easy to find. Use tooltips and accessible names
  for collapsed navigation icons. Limit content width on ultrawide displays.
- Put the next visit, reservation status, outstanding balance, and relevant
  actions first on the Dashboard. Use the space inside the workspace to
  decide when to place cards side by side and when to show tables. Stack
  requests when the reservations table needs the full width. Let longer
  facility names and references wrap while keeping short headings, status
  badges, and row actions on one line.
- Give facility images a consistent aspect ratio and responsive image sizes.
  Keep name, Pax, rates, availability, and actions readable. Make category
  selection and filters usable with touch and keyboard.
- Keep essential reservation data and actions visible without horizontal
  scrolling. Use cards where a table would crowd the content.
- Preserve booking steps, validation, and entered values across resize and
  orientation changes. Keep date and Pax inputs, prices, and the next action
  reachable. Sticky sections must leave room for the keyboard and navigation.
- Keep payment amounts, references, status, and outcomes legible. Wrap long
  values where necessary. Preserve payment and confirmation behavior.
- Stack account fields on mobile. Fit notification, account, and permission
  dialogs inside the viewport, including at short landscape heights.

## Visual and accessibility defaults

Use [the existing theme tokens](../../src/app/globals.css) and component
conventions. The current base palette uses forest green `#074C2A`, warm ivory
`#FCFAF1`, light green `#D7FEC4`, orange `#FC8B00`, and near-black green
`#131B0C`. The current repository tokens take precedence over this summary.
Use `--color-portal-green` for the sidebar surface and page titles across
Admin, Staff, and Customer.

- Use 4px or 8px spacing increments. Start with 14–16px body text, 24–28px
  mobile headings, and 28–36px desktop headings. Keep mobile inputs at 16px
  or larger and keep line lengths readable on wide screens.
- Give touch controls a target of at least 44 × 44px, inputs a height of
  44–48px, and primary buttons at least 44px. Start with 20–24px icons,
  12–16px card radii, and 16–24px card gaps. Use roughly 240–264px for an
  expanded sidebar and 64–80px for a collapsed rail.
- Use the shared control, field, and panel radius tokens for buttons and
  badges, text inputs, and surfaces such as cards, dialogs, and menus.
- Use [AdminRowAction](../../src/components/admin/row-action.tsx) for Admin
  table row links. Keep the column heading and give each icon a tooltip and
  an accessible name that identifies its record. Reserve a narrow column
  with `data-field="action"` on the header and cells. Use a 44 px target on
  touch layouts. Use Eye for details, ClipboardCheck for review, and a
  recognizable icon for other actions. Use sage hover styling for standard
  controls and red styling for destructive controls. Keep text labels on
  page, form, and confirmation actions.
- The shared Admin header shows the Dashboard greeting on the Dashboard and
  the functional page title elsewhere. Use body headings for subsections.
- Aim for [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Preserve keyboard
  access, visible focus, contrast, explicit labels, accessible names for
  icon buttons, and meaningful image alt text. Use text or icons alongside
  color. Dialogs must manage focus and restore it on dismissal. Provide
  touch and keyboard alternatives to hover interactions.
- Honor reduced-motion preferences. Verify enlarged text and browser zoom.
  Keep browser zoom enabled.

## Implementation and performance

- Use shared components and CSS Grid, Flexbox, or container queries. Keep
  calculations, form state, and permissions shared across viewport sizes.
  Prefer CSS for layout changes to avoid hydration mismatches.
- Use dynamic viewport units and safe-area insets where appropriate. Reserve
  space for fixed navigation, add scroll room for focused controls, and keep
  dialogs, sheets, and menus independently scrollable when required.
  Verify date inputs and form actions with the keyboard open. Resolve the
  element causing page overflow. Use local scrolling only for content that
  inherently requires it.
- Preserve Next.js rendering behavior, routes, authentication, permissions,
  API contracts, database integration, and reservation and payment rules.
  Reuse the stack and introduce dependencies only for a concrete need.
- Set image dimensions or an aspect ratio to prevent layout shifts. Serve
  responsive image sizes, lazy-load noncritical assets, keep client
  JavaScript and rerenders small, and avoid excessive animation.

## Customer status badges

Use [StatusBadge](../../src/components/customer/status-badge.tsx) with the
existing display label. It provides one compact shape, a decorative dot, and
readable text. The shared status tokens in [globals.css](../../src/app/globals.css)
also color reservation blocks and status labels in the Admin facility calendar.

| Tone | Customer states | Background | Text and dot |
| --- | --- | --- | --- |
| Amber | Pending, awaiting verification, unpaid balances, maintenance | `#FFF1DB` | `#92400E` |
| Green | Confirmed, verified, approved, paid | `#E2F0DF` | `#074C2A` |
| Blue | Checked in, payment processing | `#E0EFFC` | `#1E40AF` |
| Teal | Completed | `#DDF3ED` | `#115E59` |
| Red | Rejected, failed | `#FDE8E7` | `#B91C1C` |
| Gray | Cancelled, expired, no show, unavailable, unknown | `#EEEFEB` | `#525B52` |
| Purple | Refunded | `#F0E7FA` | `#6B21A8` |

Keep badge text contrast at or above 4.5:1. Badge variants are presentation
only. Continue to use domain status definitions for queries and transitions.

## Loading State Standard — Mandatory

All new and modified application interfaces must use content-aware skeletons
when loading asynchronous content. This applies to the Public Website,
Customer, Admin, and Staff interfaces, including pages, tables, cards,
dialogs, photos, and details panels.

- Use the [shared Skeleton component](../../src/components/ui/skeleton.tsx)
  and match the expected structure, dimensions, and responsive layout.
  Reserve image space and keep navigation and unaffected controls interactive.
- Use the [shared image frame](../../src/components/shared/loading-image.tsx)
  for website and workspace images. Its skeleton sits behind the image so a
  decoded hero can paint before hydration. Reserve map space with saved crop
  dimensions where available, and keep fallback content in the same frame.
- Replace only the loading content. Show empty or error states after the
  request resolves. Respect reduced motion, keep skeleton shapes out of the
  accessibility tree, and provide a concise accessible loading status.
- Use contextual button text such as **Saving…**, **Submitting…**, or
  **Approving…** for pending actions. Use a progress bar when measurable
  progress is available.
- Do not use circular spinners, rotating loader icons, full-page spinner
  overlays, or artificial production delays. Replace application-owned
  spinners when modifying existing components where practical.

## Browser verification and definition of done

Test affected pages and shared components at these viewport widths in pixels.
Use suitable heights and cover both orientations where relevant.

| Coverage | Widths |
| --- | --- |
| Small mobile | 320, 360 |
| Standard mobile | 375, 390, 414 |
| Large mobile | 430 |
| Tablet portrait | 768, 820, 834 |
| Tablet landscape | 1024, 1194 |
| Laptop | 1280, 1366 |
| Desktop | 1440, 1920 |
| Large desktop | 2560 |

- Run the [Playwright responsive suite](../../tests/responsive), relevant
  unit tests, type checking, and linting. Use its documented environment for
  guarded routes. Include the affected route or component in regression
  coverage when an existing assertion would miss the issue.
- Verify overflow, clipping, touch targets, keyboard navigation, visible
  focus, menu and dialog bounds, sticky action reachability, and layout
  under zoom. Check form validation and state retention after resize or
  orientation change. Exercise the normal navigation and workflows.
- Inspect representative screenshots. Distinguish physical-device checks
  from emulation. State the routes, viewport coverage, and any environmental
  limitation or skipped checks in the handoff.
- Complete the relevant checks for every frontend change, including
  desktop-focused requests. A task is done when the interface passes the
  relevant browser, accessibility, functionality, lint, type, and test
  checks, or any environmental blocker has been reported explicitly.
