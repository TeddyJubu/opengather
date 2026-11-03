# Implementation progress

**Status:** P0 complete; P1 started. 16 of 255 requirements accepted (FND-001..010, AUTH-001..006). P0-T01, P0-T02, P0-T03, the P0 acceptance gate (P0-GATE), P1-T01 and P1-T02 are done. Bounded investigation 5 (design slice) was moved to P1-T05 by owner decision (DECISIONS.md CC-001); it is not done.

## Phase P0: project foundations

| Task | Features | Status | Evidence |
|---|---|---|---|
| P0-T01 | FND-001, FND-002, FND-003 | done | `pnpm quality:check` exit 0 (32 unit, 10 integration, 6 e2e, 4 a11y), `pnpm verify:task -- P0-T01` exit 0 with 0 skipped, clean-checkout run, review findings resolved. See `tasks/backlog.json` evidence and `artifacts/p0-t01/`. |
| P0-T02 | FND-004..007 | done | Hosted CI on pull request 1 succeeded ([run 41245339700](https://github.com/TeddyJubu/opengather/actions/runs/41245339700)): full `quality:check` plus the OSV-Scanner dependency review. `pnpm verify:task -- P0-T02` exit 0; both review rounds' findings fixed or accepted with reasons. |
| P0-T03 | FND-008..010 | done | `pnpm quality:check` exit 0 (158 unit, 39 integration, 27 e2e, 8 axe), `pnpm verify:task -- P0-T03` exit 0 with 0 skipped; screenshots reviewed at 4 sizes in light and dark; fresh-context review findings fixed or accepted with reasons. Hosted CI on pull request 2 succeeded at `01de150` ([run 41324881321](https://github.com/TeddyJubu/opengather/actions/runs/41324881321)): full `quality:check` plus the OSV-Scanner dependency review. |
| P0-GATE | — | done | Audit re-ran `quality:check` and `verify:task` for P0-T01, P0-T02 and P0-T03 on `ad348dc` (all exit 0) and confirmed every cited commit and CI run. Investigations 1, 3 and 4 closed with tests (ADR-023..025); investigation 5 moved to P1-T05 (CC-001, owner decision 2026-11-02). The fresh-context review found 0 release-blocking issues; R1, R2, R4..R7 fixed with tests. `pnpm verify:task -- P0-GATE` exit 0 after the move. |

## Phase P1: web parity core

| Task | Features | Status | Evidence |
|---|---|---|---|
| P1-T01 | AUTH-001, AUTH-002, AUTH-003 | done | `pnpm quality:check` exit 0 (184 unit, 111 integration, 37 e2e, 16 axe; prod audit clean), `pnpm verify:task -- P1-T01` exit 0 (29 unit, 58 integration, 7 e2e, 8 axe, 0 skipped, no waivers), `python3 scripts/validate_spec.py` exit 0. Negative controls: no invitation check fails 3 scope tests, no endpoint allowlist fails 11. Screenshots reviewed at 375 px. Fresh-context review: 1 important, 4 moderate, 4 low findings and 6 test gaps, all fixed with tests or answered (ADR-027). PR 4 bot review: 12 of 14 findings fixed (including an atomic code budget), 2 declined with reasons. Logs in `artifacts/p1-t01/`. Pull request 4 merged at `dbeef1f`; hosted CI succeeded on the final PR head `5b69866` ([run 41407215496](https://github.com/TeddyJubu/opengather/actions/runs/41407215496)) and on `main` after the merge ([run 41426655787](https://github.com/TeddyJubu/opengather/actions/runs/41426655787)). |
| P1-T02 | AUTH-004, AUTH-005, AUTH-006 | done | `pnpm quality:check` exit 0 on the final tree (222 unit, 165 integration, 46 e2e, 24 axe; prod audit clean), `pnpm verify:task -- P1-T02` exit 0 (47 unit, 52 integration, 9 e2e, 8 axe, 0 skipped, no waivers), `python3 scripts/validate_spec.py` exit 0. Failed runs kept as evidence with causes (host load; an ECONNRESET fixed by `Connection: close`; hosted CI on PR 5 exposed a sign-in delivery backlog, one job per 2 s, which was also the P1-T01 intermittent: fixed with burst fetching and per-job settlement). PR 5 bot review: 18 findings, all fixed. 10 of 10 negative controls caught. Screenshots reviewed at 375 px (5 visual bugs found and fixed). Two fresh-context reviews (auth diff; avatar pipeline): 3 important and 7 moderate findings fixed with tests, the rest recorded in ADR-028/029. sharp/libvips made a required dependency by owner decision 2026-11-03 (ADR-028). Logs in `artifacts/p1-t02/`. Pull request 5 merged at `47a27d6`; hosted CI succeeded on the final PR head `2dc4771` ([run 41546067371](https://github.com/TeddyJubu/opengather/actions/runs/41546067371)) and on `main` after the merge ([run 41643584484](https://github.com/TeddyJubu/opengather/actions/runs/41643584484)). |

## What exists and runs

- pnpm workspace: `apps/web` (Next.js 16), `apps/worker` (pg-boss on Node 26), `packages/{domain,db,adapters,test-support}`, and `infra/compose.yaml` (PostgreSQL 18.6 + Mailpit, digest-pinned, loopback only).
- Design-system foundation (FND-009): Tailwind 4 semantic tokens in light and dark (contrast-tested), self-hosted OFL fonts (Inter, Fraunces), primitives in `apps/web/src/ui` (Button with Radix Slot, TextField, ErrorSummary, Skeleton, AppNav), and a responsive app shell with skip link. A development-only `/design` style guide shows them; production returns 404.
- Identity and licenses (FND-008): `docs/ASSETS.md`; the working name lives only in `packages/domain/src/brand.ts`.
- Fixtures (FND-010): `@opengather/test-support` with deterministic seed users and events (Asia/Dhaka, New York fall-back and spring-forward crossings, a repeated-hour start), Bangladesh phone fixtures, and `ManualClock`. Lint keeps it out of shipped code.
- First real slice: the worker heartbeat (written by the worker, read by the web through the same domain module); a development-only `/system` status page; and a diagnostic email that goes from web command to pg-boss job to worker to SMTP to Mailpit.
- Verified technical decisions (P0-GATE): transactional enqueue through `Runtime.transaction` with worker-crash recovery (ADR-023), the Better Auth guest-scope mechanism as a tested spike (ADR-024), fork-vs-build (ADR-025), baseline security headers (ADR-026).
- Authentication (P1-T01, ADR-027): email one-time codes on Better Auth 1.7.13, delivered through the outbox and worker. A guest verifies at an invitation link and gets a session scoped to that one event (the scope comes from a server-side invitation lookup); an explicit "create an account" sign-in promotes the same identity, so its RSVPs come along and nobody else's do. Screens: `/e/[slug]` (verify, then RSVP Going/Maybe/Can't go), `/sign-in`, `/account`. A minimal events/invitations/participations core (migration 0001) exists for this; there is no host UI yet.
- Account settings (P1-T02, ADR-028, ADR-029) at `/settings`: signed-in devices (sign out one or everywhere, enforced server-side; a one-day absolute guest-session lifetime), profile (name, photo, bio, month/day birthday, allowlisted links; email never shown), notifications (event/conversation/community by email/push, per-event mute from the invitation page; transactional messages always sent). Avatars are re-encoded by the worker with sharp/libvips (metadata stripped, 40 MP and 15 MB limits, quarantine, owner-only serving). Migrations 0002 and 0003.
- Command contract: dev, build, lint, typecheck, test:unit, test:integration, test:e2e, test:a11y, quality:check and verify:task all exist and were run.

## Not yet done (do not count as complete)

Bounded investigation 5 (design slice), now owned by P1-T05 as an owner-review criterion. Blocks, data export and deletion, account recovery and display settings (AUTH-007..010, P1-T03), other sign-in methods, a sender that calls `mayNotify`, push delivery, host-facing events and invitations (EVT-*, INV-*: no editor or invite sending, rows come from repository functions), persisted seed rows, branch protection, Docker images for web/worker, reverse proxy, backups or license file. No public deployment, real email or payments.

## Release state

Internal alpha: not built. Web release candidate: not built. Native clients: not built. Public deployment and live payment activation: not authorized.
