# Next implementation session

## Current reality (2026-11-01)

Private GitHub repository `TeddyJubu/opengather`, default branch `main`. CI (`.github/workflows/ci.yml`) runs `pnpm quality:check` on pushes and pull requests, plus an OSV-Scanner dependency review on pull requests (ADR-020). A clean checkout runs with `pnpm install && pnpm dev` (PostgreSQL + Mailpit in Docker, migrations, web at http://127.0.0.1:3210, worker).

| Task | Status |
|---|---|
| P0-T01 (FND-001..003) | done |
| P0-T02 (FND-004..007) | done. FND-005 proved by hosted PR run 41245339700. |
| P0-T03 (FND-008..010) | done. Hosted CI on pull request 2 passed at `01de150` ([run 41324881321](https://github.com/TeddyJubu/opengather/actions/runs/41324881321)). |
| P0-GATE | planned; depends on P0-T01..03 |

## Last verification (actually run)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` (P0-T03) | 0 | artifacts/p0-t03/quality-check.log |
| `pnpm verify:task -- P0-T03` | 0 | artifacts/verify/P0-T03.json |
| GitHub Actions CI on pull request 2 (P0-T03, `01de150`) | success | https://github.com/TeddyJubu/opengather/actions/runs/41324881321 |
| GitHub Actions CI on pull request 1 (P0-T02) | success | https://github.com/TeddyJubu/opengather/actions/runs/41245339700 |

## Next action

1. Start P0-GATE, the independent P0 acceptance gate. Read its entry in `tasks/backlog.json` first.

## Known limits carried forward

- The FND-003 lint boundary is pattern-based; dynamic `import()` built from a string is a code-review concern.
- `/system`'s static loading shell ships in the 404 payload. The source is public and no status data leaks; the e2e test asserts that.
- Layer waivers live in `tasks/test-contracts.json` (`layer_coverage`). Reviewers should challenge them. Current waivers: AT-FND-002 authorization, AT-FND-006 integration and authorization, AT-FND-007 unit and authorization.
- `recreateDatabase` guards by database name only (the URL is a test constant).
- No branch protection on `main`: a pull request can edit the workflow or `scripts/osv-diff.mjs` to pass its own checks (ADR-020). Required checks on a private repository need a paid GitHub plan or a public repository.
- Seed users and events are data only (`packages/test-support/src/seed.ts`); there are no users or events tables yet. P1-T01 (auth) and P1-T04 (events) should insert them so later tests share the same world.
- Seed phone numbers are syntactically valid and may be real subscribers. The task that adds SMS/WhatsApp must add a domain-level guard refusing `FIXTURE_PHONE_NUMBERS` outside production (adapters cannot import test-support).
- Skipped-hour (spring-forward gap) local times are not seeded; local-to-UTC conversion and its rejection of nonexistent times belong to CAL-02.
- The design system is reviewed by the agent only. DESIGN_SPEC's owner design gate applies to the first invitation/editor/RSVP slice. There is no theme toggle (system preference only) until AUTH-010 display settings.
- Fonts cover the Latin subset; Bengali and other scripts use system fonts. Distributed builds must ship the OFL notices for Inter and Fraunces (docs/ASSETS.md).
- Two moderate dev-only advisories remain (esbuild via drizzle-kit, minimatch via eslint; docs/VERSIONS.md).

## Environment notes

- Local global Node is 26.7.0 (below the 26.12.1 security floor), so pnpm warns `Unsupported engine`; scripts still run on the pinned 26.13.0 that pnpm downloads. Fix with `brew upgrade node`.
- In the agent sandbox, Docker's socket, OrbStack startup, the pnpm store and local ports need sandbox bypass; contributors are unaffected.
- New desktop-app worktrees (`.claude/worktrees/*`) get a clone of the root `node_modules` only, without the per-package `apps/*/node_modules` and `packages/*/node_modules`. Lint passes, but typecheck and `packages/db` tests fail with `Cannot find module 'drizzle-orm'`. Run `pnpm install --frozen-lockfile --offline` first, outside the sandbox. Inside it, pnpm falls back to an empty worktree-local store and asks to delete `node_modules`; do not force that with `CI=true`.
- `NODE_USE_SYSTEM_CA=1` in the shell makes the sandboxed Node print "failed to copy trust settings"; this is harmless noise.

## Outstanding owner decisions

Working name and license (AGPL-3.0-only recommended; note the LGPL libvips item in docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts, branch protection. None block P0-T03.
