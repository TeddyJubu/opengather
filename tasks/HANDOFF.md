# Next implementation session

## Current reality (2026-11-05)

Private GitHub repository `TeddyJubu/opengather`, default branch `main`. CI (`.github/workflows/ci.yml`) runs `pnpm quality:check` on pushes and pull requests, plus an OSV-Scanner dependency review on pull requests (ADR-020). A clean checkout runs with `pnpm install && pnpm dev` (PostgreSQL + Mailpit in Docker, migrations, web at http://127.0.0.1:3210, worker).

| Task | Status |
|---|---|
| P0-T01 (FND-001..003) | done |
| P0-T02 (FND-004..007) | done. FND-005 proved by hosted PR run 41245339700. |
| P0-T03 (FND-008..010) | done. Hosted CI on pull request 2 passed at `01de150` ([run 41324881321](https://github.com/TeddyJubu/opengather/actions/runs/41324881321)). |
| P1-T01 (AUTH-001..003) | done. Pull request 4 merged to `main` at `dbeef1f` (2026-11-02). Hosted CI passed on the final PR head `5b69866` ([run 41407215496](https://github.com/TeddyJubu/opengather/actions/runs/41407215496)) and on `main` after the merge ([run 41426655787](https://github.com/TeddyJubu/opengather/actions/runs/41426655787)). Better Auth email codes, event-scoped guest sessions, account claim, minimal invitation core (ADR-027). |
| P1-T02 (AUTH-004..006) | done. Pull request 5 merged to `main` at `47a27d6` (2026-11-03). Hosted CI passed on the final PR head `2dc4771` ([run 41546067371](https://github.com/TeddyJubu/opengather/actions/runs/41546067371)) and on `main` after the merge ([run 41643584484](https://github.com/TeddyJubu/opengather/actions/runs/41643584484)). Sessions (sign out one or everywhere, one-day guest lifetime), profile with a worker-sanitised avatar, notification preferences and per-event mute (ADR-028, ADR-029). |
| P1-T03 (AUTH-007..010) | done. Pull request 6 merged to `main` at `ffbdfc4` (2026-11-04). Hosted CI passed on the final PR head `fc5b1d1` ([run 41788504822](https://github.com/TeddyJubu/opengather/actions/runs/41788504822)) and on `main` after the merge ([run 41791754662](https://github.com/TeddyJubu/opengather/actions/runs/41791754662)). Blocks, private export and deletion, invitation recovery, display preferences; migration 0004 (ADR-030). `verify:task -- P1-T03` exit 0 on the merged tree. |
| P1-T04 (EVT-001..003) | done. Pull request 7 merged to `main` at `1da45e3` (2026-11-05). Hosted CI passed on the final PR head `1ae0793` ([run 41817303622](https://github.com/TeddyJubu/opengather/actions/runs/41817303622)) and on `main` after the merge ([run 42057590418](https://github.com/TeddyJubu/opengather/actions/runs/42057590418)). `verify:task -- P1-T04` exit 0 on the merged tree (21 unit, 16 integration, 3 e2e, 4 axe). Autosaving drafts, safe rich description, 120-character titles, IANA-zone times with skipped/repeated hours (ADR-031). |
| P1-T06, P1-T08, P1-T10 (rest of the hosting MVP, ADR-031) | in_progress. Merged to `main` with PR 6. `verify:task -- P1-T06` exit 1: EVT-007 lacks retry-safe creation and event mode, EVT-009 lacks a change-notification preview; EVT-008 covered. P1-T08 lacks EVT-014 archive/delete and full EVT-015 states; P1-T10 lacks mapped unit/authorization coverage for INV-001 and any test that clicks Copy/Share for INV-002 (INV-003 is mapped). Each also waits on its planned dependency (P1-T05, P1-T07, P1-T09). |
| P0-GATE | done. Every ROADMAP P0 gate item has evidence (`tasks/backlog.json` P0-GATE `gate_items`). Investigations 1, 3 and 4 closed (ADR-025, ADR-024, ADR-023); investigation 5 moved to P1-T05 by owner decision (DECISIONS.md CC-001). Fresh review fixes R1, R2, R4..R7 landed with tests. |

## Live deployment (2026-11-08, owner-approved)

https://events.thewomenscollective.club runs image `cool-events:13ce71e` (built from `Dockerfile`, linux/amd64) on the owner's VPS (`ssh natasa`, 2 CPU / 8 GB, shared with other sites).

- Stack: `/opt/cool-events/compose.yaml` (copy of `infra/compose.prod.yaml`) with `/opt/cool-events/.env` (mode 600; generated `POSTGRES_PASSWORD` and `AUTH_SECRET`, never printed). Services: postgres, migrate (one-shot), web, worker. Volumes `cool-events_pgdata` and `cool-events_media`. No host ports published.
- Proxy: the shared Caddy container `nbwc-caddy-1` (config `/opt/nbwc/Caddyfile`, a git repo) has an appended `events.thewomenscollective.club` block proxying to `cool-events-web:3210` over the `nbwc_default` network; commit `566e54e` there, backup `/opt/nbwc/backups/Caddyfile.before-cool-events-20261108`. DNS: `events` A record to 72.61.9.27, Cloudflare proxy off.
- Email: Cloudflare Email Service SMTP (`smtps://api_token:<token>@smtp.mx.cloudflare.net:465`) from `no-reply@thewomenscollective.club`; the domain was already onboarded for sending.
- Verified: compose `up --wait` exit 0 (all healthy), migrations applied, worker `mode=production`, public HTTPS 200 with a trusted certificate, `/api/v1/health` ok, `/system` 404, existing sites on the same Caddy unchanged (200/303), SMTP login accepted. Not verified: actual delivery of a message (sending to any address needs Cloudflare Workers Paid), backups (none scheduled yet), image digest pinning.
- Demo accounts (2026-11-08, owner request, image `cool-events:ef3e6fa`): `demo-host@cool-events.test` (owns the sample event `Demo: welcome supper`) and `demo-member@cool-events.test` (invited), inserted directly in the production database. They sign in with `DEMO_SIGN_IN_CODE` from the server `.env` (random, never printed); remove that line and `docker compose up -d` to turn them off. Verified live: both sign in, only the host sees the event at `/host`, the code is refused for any other address.
- Email delivery is broken: every sign-in code job fails with `550 5.7.1 Not authorized to send from domain thewomenscollective.club`. The domain is onboarded for Email Sending (cf-bounce records exist), but the SMTP token belongs to a different Cloudflare account that cannot see the zone. Needs a token with **Email Sending: Edit** created in the account that owns the domain.
- Redeploy: build `docker build --platform linux/amd64 -t cool-events:<sha> .`, `docker save ... | gzip | ssh natasa 'gunzip | docker load'`, set `IMAGE` in the server `.env`, `docker compose up -d --wait` in `/opt/cool-events`.

## Rename and simplification (2026-11-08, branch `cool-events`, not yet merged)

Owner request: rename the app to cool-events and simplify the codebase. No requirement status changed.

- Rename: display name `Cool Events` (`PRODUCT_NAME`, still shown with the working-name notice), package scope `@cool-events/*`, compose project `cool-events` (volume `cool-events_pgdata`), Postgres user and database `cool_events`, env vars `COOL_EVENTS_MODE` and `COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD`, export format `cool-events-export/1`. GitHub links to `TeddyJubu/opengather` keep the real repository name. The old local `opengather` containers and `opengather_pgdata` volume were left untouched; `pnpm infra:up` creates fresh ones.
- Simplification: net about -330 lines across domain, db/adapters/worker, web and tests/scripts. No schema, migration, test title or assertion change. New shared modules: `apps/web/src/server/guard.ts` (server-action guard, `unlessForbidden`), `apps/web/src/ui/form-status.tsx`, `apps/web/app/settings/sections.ts`; shared e2e helpers in `e2e/auth-fixtures.ts`, Mailpit polling in `tests/mailpit.ts`.
- Verification (local, 2026-11-08): format, spec, lint, typecheck exit 0; 247 unit, 194 integration, 54 e2e, 36 a11y passed; `pnpm build` exit 0; `pnpm audit:deps` exit 0 (2 moderate dev-only advisories, below the high threshold; the lockfile changed only in workspace names). Hosted CI not run for this branch.

## State-machine unification (2026-11-10, branch `cool-events`, uncommitted)

Owner request: find every implicit state machine and make one decision that lifts UX, DX and AX without breaking anything. Delivered as ADR-032.

- Inventory: event `status`, media/avatar, export, deletion, invitation delivery (three timestamps), participation (intent × moderation × allocation × revoked) and the avatar editor phase. Each was re-derived from status strings or flags at several call sites, so illegal combinations were representable.
- Mechanism: pure kernel `packages/domain/src/machine.ts` (`defineMachine`, `definePhase`, `machineMap`) plus the registry `machines.ts` (`stateMap()` as plain JSON). `writesFrom(on)` feeds the db writers' `from: readonly string[]` SQL guard, so the model and the guard cannot drift; the media writers gained a state guard they previously lacked. A self-move (publish→publish, cancel→cancel) is an idempotent no-op.
- Boundary: total, fail-closed projections turn the plain-`text` columns into declared unions; an unknown stored value reads as the closed/safe state. Labels are exhaustive projections and never decision inputs (venue via `hasConfirmedPlace`, host summary via the domain `tally`/`capacity.taken`, RSVP confirmation copy via the server-reached `phase`).
- Client: no shared action hook (the avatar editor already carries an explicit union and a server-derived phase; the manage/form flows are bespoke). Three surgical UX fixes: the error summary arms on submit and takes focus when the errors actually render; the export panel suppresses its optimistic note once authoritative server text exists; draft autosave stops doomed retries after a version conflict.
- No migration, no new dependency; lock order (identity → event → capacity → participation), transactions and the outbox unchanged.

Verification (actually run, local):

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` final | 0 (300 unit, 194 integration, 54 e2e, 36 a11y; build/lint/typecheck/format/spec clean; audit no production vulnerabilities) | artifacts/quality-check-2.log |
| `pnpm quality:check` first | 1 (3 e2e: two focus regressions introduced by the error-summary change, since fixed; one pre-existing export race) | artifacts/quality-check.log |
| focused re-run of the three failing e2e files | 0 (21 passed) | terminal output |

Screenshots inspected: `artifacts/screenshots/p1-t01/02-invite-validation.png`, `p1-t01/05-invite-confirmed.png`, `p1-t03/08-data-queued.png`, `p1-t03/09-data-ready.png`.

Known limit carried: the export "queued" paint in `e2e/account-data.e2e.ts` is load-sensitive (under heavy parallel load the worker can finish before the first refresh lands, skipping the transient state). It passed in isolation and in the final full run; the test was not weakened.

## Last verification (actually run, P1-T04 / PR 7)

| Command | Exit | Artifact |
|---|---|---|
| Hosted CI, PR 7 head `1ae0793` | 0 | [run 41817303622](https://github.com/TeddyJubu/opengather/actions/runs/41817303622) |
| Hosted CI, `main` at `1da45e3` (merge of PR 7) | 0 | [run 42057590418](https://github.com/TeddyJubu/opengather/actions/runs/42057590418) |
| Hosted CI, PR 7 at `54aee71` | cancelled (superseded by `1ae0793`) | [run 41816972437](https://github.com/TeddyJubu/opengather/actions/runs/41816972437) |
| `pnpm verify:task -- P1-T04` on merge commit `1da45e3` | 0 (21 unit, 16 integration, 3 e2e, 4 axe, 0 skipped, no waivers) | artifacts/verify/P1-T04.json, artifacts/hosting/verify-P1-T04-merged.log |

## Earlier verification (P1-T03 after the PR 6 merge)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm verify:task -- P1-T03` on merge commit `ffbdfc4` | 0 (42 unit, 13 integration, 5 e2e, 8 axe, 0 skipped, no waivers) | artifacts/verify/P1-T03.json, artifacts/p1-t03/verify-merged.log |
| Hosted CI, PR 6 head `fc5b1d1` | 0 | [run 41788504822](https://github.com/TeddyJubu/opengather/actions/runs/41788504822) |
| Hosted CI, `main` at `ffbdfc4` | 0 | [run 41791754662](https://github.com/TeddyJubu/opengather/actions/runs/41791754662) |
| Hosted CI, PR 6 at `0927c77` | 1 (one axe test's locator also matched Next's route announcer; test fixed in `fc5b1d1`) | [run 41786677519](https://github.com/TeddyJubu/opengather/actions/runs/41786677519) |
| `pnpm quality:check` locally after the review fixes (runs 5 and 6) | 1 (e2e timeouts with host load average about 30; unit and integration passed; recorded in tasks/backlog.json) | artifacts/hosting/quality-check-5.log, -6.log |

## Earlier verification (P1-T03, working tree on top of `fa1b3ab`)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm verify:task -- P1-T03` run 1 | 1 (axe colour-contrast on the display page right after saving a dark theme: buttons mid colour transition; fixed by swapping theme attributes with transitions off) | terminal output |
| `pnpm verify:task -- P1-T03` run 2 | 1 (axe document-title on `/account-deleted`: the client redirect changes the URL before the title commits; the test now waits for the title) | terminal output |
| `pnpm exec playwright test e2e/account-data.a11y.ts --repeat-each 3` | 0 (24/24) | artifacts/p1-t03/a11y-repeat.log |
| `pnpm verify:task -- P1-T03` final | 0 (42 unit, 10 integration, 5 e2e, 8 axe, 0 skipped, no waivers) | artifacts/verify/P1-T03.json, artifacts/p1-t03/verify-task.log |
| `pnpm quality:check` | 0 (226 unit, 175 integration, 51 e2e, 32 axe; prod audit clean) | artifacts/p1-t03/quality-check.log |

## Previous verification (P1-T02, working tree on top of PR 5 head `b5424e1`)

| Command | Exit | Artifact |
|---|---|---|
| `pnpm quality:check` run 1 (checkpoint, before the avatar) | 0 | artifacts/p1-t02/quality-check-1.log |
| `pnpm quality:check` run 2 | 1 (ESLint fixture case in `tests/architecture.unit.test.ts` hit its 5 s timeout at load average 14-17; the real-tree boundary check passed) | artifacts/p1-t02/quality-check-2.log |
| `pnpm verify:task -- P1-T02` run 1 | 1 (4 browser sign-in waits timed out at load 30-42; rerun unchanged at load 11 passed) | artifacts/p1-t02/verify-P1-T02.log |
| `pnpm verify:task -- P1-T02` run 3 | 1 (ECONNRESET after an upload refused before its body was read; fixed with `Connection: close`) | artifacts/p1-t02/verify-final.log |
| `pnpm quality:check` run 5 | 1 (the P1-T01 intermittent: delivery job `created`, `started_on` null, never fetched in 20 s; no pg-boss error logged) | artifacts/p1-t02/quality-final2.log |
| Hosted CI on PR 5 at `b5424e1` ([run 41540889137](https://github.com/TeddyJubu/opengather/actions/runs/41540889137)) | 1 (2 sign-in mail waits: a FIFO backlog of delivery jobs behind a one-job-per-2 s worker; reproduced with `--no-cache` file order, fixed with burst fetching, see Known limits) | run log |
| `pnpm verify:task -- P1-T02` run after the PR 5 fixes | 1 (a two-device test shared one network, so the 8 s resend delay ate its 30 s budget; the second device now uses its own network) | artifacts/p1-t02/verify-pr5-fix.log |
| `pnpm verify:task -- P1-T02` final | 0 (47 unit, 52 integration, 9 e2e, 8 axe, 0 skipped, no waivers) | artifacts/verify/P1-T02.json, artifacts/p1-t02/verify-pr5-fix2.log |
| `pnpm quality:check` final | 0 (222 unit, 165 integration, 46 e2e, 24 axe; prod audit clean) | artifacts/p1-t02/quality-pr5-fix2.log |
| `python3 scripts/validate_spec.py` (after the tracker edits) | 0 | artifacts/p1-t02/spec-check.log |
| 10 negative controls (one mutation each, restored) | 1 each, by design | artifacts/p1-t02/negative-*.log |

## Next action

1. Next by order is P1-T05 (cover, themes, physical/online location, owner design review), which also unblocks P1-T06. Then close P1-T06's gaps: an idempotency key on event creation, and a change-notification preview once NTF-* exists.
2. P1-T05 owns bounded investigation 5 (CC-001): capture phone-size screenshots of the real invitation/editor/RSVP flow and get the owner's review before the theme set grows past the first theme. Record it as `{"kind": "owner_review", "owner_review": "investigation-5", ...}` evidence; `verify:task -- P1-T05` fails until it exists.

## Proposed follow-ups (not yet tasks)

- Review R3: `validate_spec.py` cannot open `artifacts/verify/<ID>.json` (gitignored), so a done task's verify:task result is only as honest as its tracker entry. Options: a CI step that re-runs `verify:task` for tasks whose status changes, or committing a hash of the report with the real commit SHA. Needs a tracker task.
- Review R8: add an HTTP-level production test (`Next-Action` POST) with the first non-diagnostic server action. P1-T02's settings actions are now the candidates (argument-shape rejection and the denied mapping are tested only through the domain and e2e).
- `better-auth`'s optional `vitest` peer puts vite and lightningcss (MPL-2.0) on a production path (docs/VERSIONS.md inventory): add a `better-auth>vitest: '-'` override like the drizzle-kit one, after checking Better Auth never imports it at runtime.
- `tests/architecture.unit.test.ts`: the first ESLint fixture case pays type-aware ESLint's cold start inside its 5 s budget and times out under heavy host load (twice in P1-T02). Warm ESLint in a `beforeAll` with its own timeout, so the per-case budget measures the check.
- Media retention job: sweep files left by a crash between storing and committing, quarantined assets whose retries were exhausted, and `deleted` rows (ADR-028).
- The compose file, when written, needs a worker memory limit sized for a 40 MP decode (about 160-320 MB per image) and one media volume mounted at the same `STORAGE_ROOT` in web and worker.

## Known limits carried forward

- P1-T03 (ADR-030) residual risks: no sender calls `mayContact` yet (INV-*/MSG-* must); expired export files that are never read again are not swept (retention job); one queued export is the only rate limit; deletion has no grace period or undo; the ownership-transfer and retained-ledger rows on the deletion page are always empty until ORG-*/EVT-* hosting and PAY-*.

- `Runtime.transaction` (ADR-023) is the only supported way to enqueue a job together with business rows. Set each queue's `expireInSeconds` to its handler's real bound. Crash recovery takes that interval plus up to about 60s for pg-boss to detect the expired claim (the longer of `superviseIntervalSeconds` and `monitorIntervalSeconds`, both 60s by default), so about 960s with the 900s default.
- Settings (ADR-029) residual risks: no sender calls `mayNotify` yet (the first notification feature must); push preferences are stored before push delivery exists; a browser that switches invitations keeps its old guest row until that row's one-day lifetime ends; Next's server-action origin check admits a request with no `Origin` header.
- Avatars (ADR-028) residual risks: decoding shares the worker process (no separate sandbox); no virus/content scan; only the owner can see an avatar until guest lists define who else may; queue options apply only when a queue is first created.
- Distribution: sharp is a required production dependency since P1-T02 (owner decision 2026-11-03), so any shipped image must carry the LGPL-3.0 libvips notices and keep it replaceable (docs/VERSIONS.md). The project's own licence is still undecided.
- Auth (ADR-027) residual risks: the instance-wide code cap is not serialised across addresses (a few extra codes under concurrency; per-network and per-address budgets are atomic); plus-addressing spreads one inbox across addresses (bounded by the instance cap); a network can spend one challenge's 5 attempts; a stranger who verifies their own address at a link gets a rightless `auth_users` row; `auth_code_requests` is pruned on write after 24 hours until a retention job exists.
- Production needs `AUTH_TRUSTED_PROXIES` when the reverse proxy appends `X-Forwarded-For`; otherwise every client shares one budget (docs/OPERATIONS.md).
- `pnpm-workspace.yaml` overrides `better-auth>drizzle-kit` to `-` (a CLI-only optional peer). Re-check it on each better-auth upgrade.
- Resolved in P1-T02 (ADR-029): the P1-T01 intermittent where `tests/auth-code.int.test.ts`'s first mail waits timed out with the job `created` and never fetched. Cause: a FIFO backlog. Integration files that sign many people in without a worker (now including the P1-T02 suites) leave delivery jobs queued; pg-boss's default worker takes one job per 2 s poll, so the test's job sat behind about 20 others (about 40 s). Reproduced deterministically by running `tests/avatar.int.test.ts` then `tests/auth-code.int.test.ts` with `--no-cache` (CI's size order), fixed by burst fetching with per-job settlement in `apps/worker/src/jobs.ts`, and pinned by two tests in `tests/auth-code.int.test.ts` (a 20-job burst drains in under 5 s; a failed job is retried alone). Two other hypotheses (pg-boss's NOTIFY backstop; cross-queue serialisation) were tested and ruled out first (`artifacts/p1-t02/experiment-cross-queue.txt`).
- Anyone who ran this branch before migration 0001 was regenerated must reset the local `cool_events_e2e` database (`recreateDatabase`); CI starts fresh.
- The FND-003 lint boundary is pattern-based; dynamic `import()` built from a string is a code-review concern.
- `/system`'s static loading shell ships in the 404 payload. The source is public and no status data leaks; the e2e test asserts that.
- Layer waivers live in `tasks/test-contracts.json` (`layer_coverage`). Reviewers should challenge them. Current waivers: AT-FND-002 authorization, AT-FND-006 integration and authorization, AT-FND-007 unit and authorization.
- `recreateDatabase` guards by database name only (the URL is a test constant).
- No branch protection on `main`: a pull request can edit the workflow or `scripts/osv-diff.mjs` to pass its own checks (ADR-020). Required checks on a private repository need a paid GitHub plan or a public repository.
- Seed users and events are data only (`packages/test-support/src/seed.ts`). P1-T01 added users and events tables but did not insert the seed rows; P1-T04 (events) should insert them so later tests share the same world.
- Seed phone numbers are syntactically valid and may be real subscribers. The task that adds SMS/WhatsApp must add a domain-level guard refusing `FIXTURE_PHONE_NUMBERS` outside production (adapters cannot import test-support).
- Skipped-hour (spring-forward gap) local times are not seeded; local-to-UTC conversion and its rejection of nonexistent times belong to CAL-02.
- The design system is reviewed by the agent only. DESIGN_SPEC's owner design gate applies to the first invitation/editor/RSVP slice. There is no theme toggle (system preference only) until AUTH-010 display settings.
- Fonts cover the Latin subset; Bengali and other scripts use system fonts. Distributed builds must ship the OFL notices for Inter and Fraunces (docs/ASSETS.md).
- Two moderate dev-only advisories remain (esbuild via drizzle-kit, minimatch via eslint; docs/VERSIONS.md).

## Environment notes

- Local global Node is 26.7.0 (below the 26.12.1 security floor), so pnpm warns `Unsupported engine`; scripts still run on the pinned 26.13.0 that pnpm downloads. Fix with `brew upgrade node`.
- In the agent sandbox, Docker's socket, OrbStack startup, the pnpm store and local ports need sandbox bypass; contributors are unaffected.
- New desktop-app worktrees (`.claude/worktrees/*`) get a clone of the root `node_modules` only, without the per-package `apps/*/node_modules` and `packages/*/node_modules`. Lint passes, but typecheck and `packages/db` tests fail with `Cannot find module 'drizzle-orm'`. Run `pnpm install --frozen-lockfile --offline` first, outside the sandbox. Inside it, pnpm falls back to an empty worktree-local store and asks to delete `node_modules`; do not force that with `CI=true`.
- In this worktree the pnpm store lives at `.pnpm-store/` (now in `.gitignore` and `.prettierignore`). `verify:task`, `test:e2e` and `quality:check` need Docker's socket and local port binding, so they run outside the agent sandbox (or with `sandbox.network.allowLocalBinding: true`).
- `NODE_USE_SYSTEM_CA=1` in the shell makes the sandboxed Node print "failed to copy trust settings"; this is harmless noise.

## Outstanding owner decisions

Working name and license (AGPL-3.0-only recommended; libvips is now a required LGPL-3.0 dependency, see docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts, branch protection. Investigation 5 (design slice) review, owned by P1-T05.
