# Next implementation session

## Current reality (2026-11-02)

Private GitHub repository `TeddyJubu/opengather`, default branch `main`. CI (`.github/workflows/ci.yml`) runs `pnpm quality:check` on pushes and pull requests, plus an OSV-Scanner dependency review on pull requests (ADR-020). A clean checkout runs with `pnpm install && pnpm dev` (PostgreSQL + Mailpit in Docker, migrations, web at http://127.0.0.1:3210, worker).

| Task | Status |
|---|---|
| P0-T01 (FND-001..003) | done |
| P0-T02 (FND-004..007) | done. FND-005 proved by hosted PR run 41245339700. |
| P0-T03 (FND-008..010) | done. Hosted CI on pull request 2 passed at `01de150` ([run 41324881321](https://github.com/TeddyJubu/opengather/actions/runs/41324881321)). |
| P0-GATE | done. Every ROADMAP P0 gate item has evidence (`tasks/backlog.json` P0-GATE `gate_items`). Investigations 1, 3 and 4 closed (ADR-025, ADR-024, ADR-023); investigation 5 moved to P1-T05 by owner decision (DECISIONS.md CC-001). Fresh review fixes R1, R2, R4..R7 landed with tests. |

## Last verification (actually run)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` on unmodified `ad348dc` (gate audit) | 0 | artifacts/p0-gate/quality-check-audit.log |
| `pnpm verify:task -- P0-T01`, `P0-T02`, `P0-T03` on `ad348dc` | 0, 0, 0 | artifacts/p0-gate/verify-P0-T01.log, verify-P0-T02.log, verify-P0-T03.log |
| Cited commits and CI runs (`git cat-file`, `gh run view`) | 0 | artifacts/p0-gate/cited-evidence.log |
| `pnpm quality:check` after the gate changes | 0 | artifacts/p0-gate/quality-check.log |
| `pnpm verify:task -- P0-GATE` before the owner decision | 1 (by design: blocker recorded) | artifacts/p0-gate/verify-P0-GATE.log |
| `python3 scripts/validate_spec.py` after CC-001 | 0 | artifacts/p0-gate/spec-check-cc001.log |
| `pnpm verify:task -- P0-GATE` after CC-001 | 0 | artifacts/p0-gate/verify-gate-cc001.log |
| `pnpm quality:check` after the PR 3 review fixes | 0 | artifacts/p0-gate/quality-check-pr3-review.log |
| `python3 scripts/validate_spec.py` after the PR 3 review fixes | 0 | artifacts/p0-gate/spec-check-pr3-review.log |
| `pnpm verify:task -- P0-GATE` after the PR 3 review fixes | 1, 1, then 0 (a chain leak fixed in the test, then a one-off 9.7s lint timing outlier) | artifacts/p0-gate/verify-gate-pr3-review-chain-leak.log, verify-gate-pr3-review-lint-timeout.log, artifacts/verify/P0-GATE.json |

## Next action

1. Start P1-T01 (AUTH-001..003); P0-GATE is done. It should turn `tests/fixtures/guest-auth/spike.ts` into the production module (ADR-024 constraints) with reviewed Drizzle migrations.
2. P1-T05 owns bounded investigation 5 (CC-001): capture phone-size screenshots of the real invitation/editor/RSVP flow and get the owner's review before the theme set grows past the first theme. Record it as `{"kind": "owner_review", "owner_review": "investigation-5", ...}` evidence; `verify:task -- P1-T05` fails until it exists.

## Proposed follow-ups (not yet tasks)

- Review R3: `validate_spec.py` cannot open `artifacts/verify/<ID>.json` (gitignored), so a done task's verify:task result is only as honest as its tracker entry. Options: a CI step that re-runs `verify:task` for tasks whose status changes, or committing a hash of the report with the real commit SHA. Needs a tracker task.
- Review R8: add an HTTP-level production test (`Next-Action` POST) with the first non-diagnostic server action.

## Known limits carried forward

- `Runtime.transaction` (ADR-023) is the only supported way to enqueue a job together with business rows. Set each queue's `expireInSeconds` to its handler's real bound. Crash recovery takes that interval plus up to about 60s for pg-boss to detect the expired claim (the longer of `superviseIntervalSeconds` and `monitorIntervalSeconds`, both 60s by default), so about 960s with the 900s default.
- The guest-scope mechanism (ADR-024) lives in `tests/fixtures/guest-auth/`; Better Auth is a root dev dependency until P1-T01.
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

Working name and license (AGPL-3.0-only recommended; note the LGPL libvips item in docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts, branch protection. Investigation 5 (design slice) review, owned by P1-T05.
