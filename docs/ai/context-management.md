# Selective context and handoffs

## Load context in three levels

1. **Instructions and scope.** Read the applicable agent instructions.
   Identify the task, current branch, and affected module. Use the
   [index](index.md) and [overview](project-context.md) when orientation is
   needed. For interrupted work, open [implementation status](implementation-status.md).
2. **Relevant documentation.** Open the matching section of the
   [codebase map](codebase-map.md) and the feature or architecture document
   that owns the affected behavior. Follow another link when it answers a
   concrete dependency. UI work requires the
   [responsive standard](../design/responsive-design.md).
3. **Current implementation.** Check `git status --short`,
   `git diff --stat`, and targeted staged or unstaged diffs. Read untracked
   files when they are relevant. Inspect the entry point, important callers,
   policy, persistence, and checks only to the extent the task requires.
   Resolve discrepancies in favor of confirmed requirements and current source.

Start searches with `rg`, `rg --files`, a language-server symbol lookup, or a
known path from the map. Prefer bounded output and relevant line ranges.
Reuse already-read information until a file changes or a check requires a
fresh read. Limit broad audits to architectural work, explicit audits, and
major refactors.

Leave `node_modules/`, `.next/`, generated clients, build or cache output,
lockfiles, large test reports, and Git history outside routine exploration.
Open them when they answer a specific question, such as the installed Next.js
guide required by AGENTS.md or a dependency resolution change.

## Keep shared knowledge useful

- Update the owner document when a route, interface, permission boundary,
  business rule, or architectural decision changes. Update a stale link
  where it is maintained. Keep small visual tweaks out of the standards
  unless they change a reusable pattern.
- Aim for 30–60 lines in a substantial agent instruction file, 30–100 in an
  index, and 100–200 in a broad guide when the subject needs it. Short
  documents are welcome. Split a focused document approaching 300 lines
  unless a longer treatment is justified.
- Keep entry files and their automatic imports minimal. Use links for
  optional context. Reuse existing documentation and replace obsolete
  statements at the source.
- Keep reusable knowledge trackable. Shared notes can name configuration
  keys and schema fields. Keep environment values, credentials, tokens,
  cookies, private records, and personal information in appropriate private
  storage. Use existing ignored locations such as `artifacts/` for local
  non-versioned scratch output.

## Resume from a checkpoint

At a meaningful checkpoint, update [implementation status](implementation-status.md)
with the active outcome, relevant files, verified work, remaining checks,
and one concrete next action. Record the branch and last reviewed commit
when useful. Identify working-tree changes separately, including staged and
untracked files. Replace stale completed notes and keep the record short.

When resuming, compare the saved baseline with current Git state and inspect
only modified files relevant to the handoff. Separate previous results from
checks you ran in the new session. Continue with the first unfinished action
after reconciling any difference. A checkpoint can point to work in a
working tree. To resume on another device, the corresponding source changes
must also be available through the team's chosen Git workflow.
