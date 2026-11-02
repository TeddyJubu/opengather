# Implementation progress

**Status:** P0 complete. 10 of 255 requirements accepted (FND-001..010). P0-T01, P0-T02, P0-T03 and the P0 acceptance gate (P0-GATE) are done. Bounded investigation 5 (design slice) was moved to P1-T05 by owner decision (DECISIONS.md CC-001); it is not done.

## Phase P0: project foundations

| Task | Features | Status | Evidence |
|---|---|---|---|
| P0-T01 | FND-001, FND-002, FND-003 | done | `pnpm quality:check` exit 0 (32 unit, 10 integration, 6 e2e, 4 a11y), `pnpm verify:task -- P0-T01` exit 0 with 0 skipped, clean-checkout run, review findings resolved. See `tasks/backlog.json` evidence and `artifacts/p0-t01/`. |
| P0-T02 | FND-004..007 | done | Hosted CI on pull request 1 succeeded ([run 41245339700](https://github.com/TeddyJubu/opengather/actions/runs/41245339700)): full `quality:check` plus the OSV-Scanner dependency review. `pnpm verify:task -- P0-T02` exit 0; both review rounds' findings fixed or accepted with reasons. |
| P0-T03 | FND-008..010 | done | `pnpm quality:check` exit 0 (158 unit, 39 integration, 27 e2e, 8 axe), `pnpm verify:task -- P0-T03` exit 0 with 0 skipped; screenshots reviewed at 4 sizes in light and dark; fresh-context review findings fixed or accepted with reasons. Hosted CI on pull request 2 succeeded at `01de150` ([run 41324881321](https://github.com/TeddyJubu/opengather/actions/runs/41324881321)): full `quality:check` plus the OSV-Scanner dependency review. |
| P0-GATE | — | done | Audit re-ran `quality:check` and `verify:task` for P0-T01, P0-T02 and P0-T03 on `ad348dc` (all exit 0) and confirmed every cited commit and CI run. Investigations 1, 3 and 4 closed with tests (ADR-023..025); investigation 5 moved to P1-T05 (CC-001, owner decision 2026-11-02). The fresh-context review found 0 release-blocking issues; R1, R2, R4..R7 fixed with tests. `pnpm verify:task -- P0-GATE` exit 0 after the move. |

## What exists and runs

- pnpm workspace: `apps/web` (Next.js 16), `apps/worker` (pg-boss on Node 26), `packages/{domain,db,adapters,test-support}`, and `infra/compose.yaml` (PostgreSQL 18.6 + Mailpit, digest-pinned, loopback only).
- Design-system foundation (FND-009): Tailwind 4 semantic tokens in light and dark (contrast-tested), self-hosted OFL fonts (Inter, Fraunces), primitives in `apps/web/src/ui` (Button with Radix Slot, TextField, ErrorSummary, Skeleton, AppNav), and a responsive app shell with skip link. A development-only `/design` style guide shows them; production returns 404.
- Identity and licenses (FND-008): `docs/ASSETS.md`; the working name lives only in `packages/domain/src/brand.ts`.
- Fixtures (FND-010): `@opengather/test-support` with deterministic seed users and events (Asia/Dhaka, New York fall-back and spring-forward crossings, a repeated-hour start), Bangladesh phone fixtures, and `ManualClock`. Lint keeps it out of shipped code.
- First real slice: the worker heartbeat (written by the worker, read by the web through the same domain module); a development-only `/system` status page; and a diagnostic email that goes from web command to pg-boss job to worker to SMTP to Mailpit.
- Verified technical decisions (P0-GATE): transactional enqueue through `Runtime.transaction` with worker-crash recovery (ADR-023), the Better Auth guest-scope mechanism as a tested spike (ADR-024), fork-vs-build (ADR-025), baseline security headers (ADR-026).
- Command contract: dev, build, lint, typecheck, test:unit, test:integration, test:e2e, test:a11y, quality:check and verify:task all exist and were run.

## Not yet done (do not count as complete)

Bounded investigation 5 (design slice), now owned by P1-T05 as an owner-review criterion. No production auth (only the ADR-024 spike), events, invitations, persisted seed rows (no users/events tables yet), branch protection, Docker images for web/worker, reverse proxy, backups or license file. No public deployment, real email or payments.

## Release state

Internal alpha: not built. Web release candidate: not built. Native clients: not built. Public deployment and live payment activation: not authorized.
