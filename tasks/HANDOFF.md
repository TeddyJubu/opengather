# Next implementation session

## Current reality (2026-10-31)

A runnable P0 foundation exists. A clean checkout runs with `pnpm install && pnpm dev`, which starts PostgreSQL and Mailpit (Docker), applies migrations, and runs the web app (http://127.0.0.1:3210) and worker. P0-T01 (FND-001..003) is `done`; its evidence and review findings are in `tasks/backlog.json` and `artifacts/p0-t01/`. The directory is **not a git repository** yet. Nothing has been committed, and initializing git and the first commit need the owner's go-ahead.

## Last verification (actually run)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` | 0 | artifacts/p0-t01/quality-check.log |
| `pnpm verify:task -- P0-T01` | 0 | artifacts/verify/P0-T01.json |
| clean copy + fresh volume: `pnpm install --frozen-lockfile && pnpm dev` | 0 (all 4 services ok; run before the review fixes, which were code-only and are covered by quality:check) | artifacts/p0-t01/clean-checkout-dev.log |
| `python3 scripts/validate_spec.py` | 0 (PASS) | — |

Screenshots reviewed: `/system` on Pixel 7 light (all running, then queued job), desktop dark (all running), desktop dark with Mailpit stopped (degraded state).

## Next action

1. Start P0-T02: FND-004 (formalize the disposable-DB harness that already exists), FND-005 (CI workflow: pinned actions, format, lint, typecheck, unit, integration with a Postgres service, build, audit, Playwright), FND-006 (threat model doc), FND-007 (tracker rules; `verify:task` already fails on missing tests).
2. Fold in bounded investigation 4 (transactional outbox + worker crash recovery) before any invitation delivery.

## Known limits carried forward

- The FND-003 lint boundary is pattern-based. A determined bypass (for example a dynamic `import()` built from a string) is a code-review concern, not a lint guarantee.
- `/system`'s static loading shell ships in the 404 payload. This was judged acceptable because the source is public and no status data leaks; the e2e test asserts that.
- `verify:task` layer waivers are explicit strings in `tasks/test-contracts.json` (`layer_coverage`). Reviewers should challenge them.

## Environment notes

- Local global Node is 26.7.0 (below the 26.12.1 security floor), so pnpm warns `Unsupported engine`; scripts still run on the pinned 26.13.0 that pnpm downloads. Fix with `brew upgrade node`.
- In the agent sandbox, Docker's socket, OrbStack startup, the pnpm store and local ports need sandbox bypass; contributors are unaffected.
- `NODE_USE_SYSTEM_CA=1` in the shell makes the sandboxed Node print "failed to copy trust settings"; this is harmless noise.

## Outstanding owner decisions

Working name and license (AGPL-3.0-only recommended; note the LGPL libvips item in docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts. None block P0-T02.
