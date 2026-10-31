# Next implementation session

## Current reality (2026-10-31)

Git repository on `main`, no remote. Commits: `ba0bd9f` (P0-T01) plus the P0-T02 commit after it. A clean checkout runs with `pnpm install && pnpm dev` (PostgreSQL + Mailpit in Docker, migrations, web at http://127.0.0.1:3210, worker).

| Task | Status |
|---|---|
| P0-T01 (FND-001..003) | done |
| P0-T02 (FND-004..007) | **blocked** on FND-005 only. FND-004, FND-006 and FND-007 are done. |
| P0-T03 | planned; depends on P0-T02 |

## Last verification (actually run)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` (format, spec, lint, types, 70 unit, 28 integration, build, 6 e2e, 4 a11y, audit) | 0 | artifacts/p0-t02/quality-check.log |
| `pnpm verify:task -- P0-T02` | 0 | artifacts/verify/P0-T02.json |
| `pnpm verify:task -- P0-T01` | 0 | artifacts/verify/P0-T01.json |
| actionlint 1.7.12 on `.github/workflows/ci.yml` | 0 | — |

## Blocker needing the owner

FND-005 requires a real pull-request run. **Owner action:** create a GitHub repository (private is fine), enable the dependency graph, and approve pushing `main`. Then: open a test PR, record the run URL and conclusion in P0-T02 evidence, and mark FND-005 and P0-T02 done.

## Next action

- If the repository is approved: push, run CI on a PR, close P0-T02, then start P0-T03 (FND-008 licensed identity/assets, FND-009 design-system foundation, FND-010 deterministic seed with Dhaka and DST zones plus a controllable clock).
- If not: P0-T03 cannot formally start (its dependency is unmet). Ask the owner whether to proceed out of order, or carry out the bounded P0 investigations (3 guest-auth scope, 4 outbox/crash recovery), which have no task dependency.

## Known limits carried forward

- The FND-003 lint boundary is pattern-based; dynamic `import()` built from a string is a code-review concern.
- `/system`'s static loading shell ships in the 404 payload. The source is public and no status data leaks; the e2e test asserts that.
- Layer waivers live in `tasks/test-contracts.json` (`layer_coverage`). Reviewers should challenge them. Current waivers: AT-FND-002 authorization, AT-FND-006 integration and authorization, AT-FND-007 unit and authorization.
- `recreateDatabase` guards by database name only (the URL is a test constant).

## Environment notes

- Local global Node is 26.7.0 (below the 26.12.1 security floor), so pnpm warns `Unsupported engine`; scripts still run on the pinned 26.13.0 that pnpm downloads. Fix with `brew upgrade node`.
- In the agent sandbox, Docker's socket, OrbStack startup, the pnpm store and local ports need sandbox bypass; contributors are unaffected.
- New desktop-app worktrees (`.claude/worktrees/*`) get a clone of the root `node_modules` only, without the per-package `apps/*/node_modules` and `packages/*/node_modules`. Lint passes, but typecheck and `packages/db` tests fail with `Cannot find module 'drizzle-orm'`. Run `pnpm install --frozen-lockfile --offline` first, outside the sandbox. Inside it, pnpm falls back to an empty worktree-local store and asks to delete `node_modules`; do not force that with `CI=true`.
- `NODE_USE_SYSTEM_CA=1` in the shell makes the sandboxed Node print "failed to copy trust settings"; this is harmless noise.

## Outstanding owner decisions

Working name and license (AGPL-3.0-only recommended; note the LGPL libvips item in docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts. None block P0-T02.
