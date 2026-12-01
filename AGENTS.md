<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project context

1. Identify the affected module. Use the [documentation index](docs/ai/index.md)
   when you need project context and the [codebase map](docs/ai/codebase-map.md)
   when you need source entry points.
2. Read the relevant sections only. Check `git status --short` and targeted
   diffs, then verify behavior in the current source before editing. Reuse
   information from unchanged files within the session.
3. For interrupted work, start with [implementation status](docs/ai/implementation-status.md).
   Reconcile it with staged, unstaged, and untracked changes. Continue from
   the first unfinished action corroborated by Git and the source.

Follow the [context maintenance workflow](docs/ai/context-management.md).
Update the authoritative document when a meaningful contract or decision
changes. Record unfinished work at meaningful checkpoints. Keep secrets,
personal data, and private records out of shared notes.

## Responsive frontend development

Every change to a layout, component, page, navigation, form, or style must follow
[the responsive design standard](docs/design/responsive-design.md). Use it to
choose breakpoints, spacing, interaction sizes, and viewport coverage. Apply
the [responsive UI workflow](.agents/skills/responsive-ui/SKILL.md) for these
tasks.

Follow the [mandatory loading state standard](docs/design/responsive-design.md#loading-state-standard--mandatory)
for asynchronous content and pending actions.

- Inspect existing components and tokens before changing the interface. Build
  mobile-first with shared components, then adapt to the available width.
- Preserve accessible keyboard and touch interaction, browser zoom, reduced
  motion, and safe-area spacing. Resolve overflow at its source.
- Verify the affected UI across mobile, tablet, laptop, and desktop widths
  even when the request describes one device. Run type checking, linting,
  relevant tests, and browser regression checks. Report any blocked or skipped
  verification explicitly.
