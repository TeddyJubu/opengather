# Implementation progress

**Status:** P0 in progress. 6 of 255 requirements accepted (FND-001..004, FND-006, FND-007). FND-005 (CI on pull requests) is implemented and locally verified but **blocked** until a GitHub repository exists.

## Phase P0: project foundations

| Task | Features | Status | Evidence |
|---|---|---|---|
| P0-T01 | FND-001, FND-002, FND-003 | done | `pnpm quality:check` exit 0 (32 unit, 10 integration, 6 e2e, 4 a11y), `pnpm verify:task -- P0-T01` exit 0 with 0 skipped, clean-checkout run, review findings resolved. See `tasks/backlog.json` evidence and `artifacts/p0-t01/`. |
| P0-T02 | FND-004..007 | blocked | FND-004, FND-006 and FND-007 are done. FND-005: workflow written and passes actionlint, and the same `quality:check` passes locally, but no hosted PR run is possible without a repository. `pnpm verify:task -- P0-T02` exit 0; review findings resolved. |
| P0-T03 | FND-008..010 | planned (waiting on P0-T02) | Interim CSS tokens only. No design system, seed or clock fixtures. |
| P0-GATE | — | planned | — |

## What exists and runs

- pnpm workspace: `apps/web` (Next.js 16), `apps/worker` (pg-boss on Node 26), `packages/{domain,db,adapters}`, and `infra/compose.yaml` (PostgreSQL 18.6 + Mailpit, digest-pinned, loopback only).
- First real slice: the worker heartbeat (written by the worker, read by the web through the same domain module); a development-only `/system` status page; and a diagnostic email that goes from web command to pg-boss job to worker to SMTP to Mailpit.
- Command contract: dev, build, lint, typecheck, test:unit, test:integration, test:e2e, test:a11y, quality:check and verify:task all exist and were run.

## Not yet done (do not count as complete)

Bounded P0 investigations 1 (fork vs build), 3 (guest auth scope), 4 (outbox/crash recovery) and 5 (design slice). No auth, events, invitations, hosted CI run, Docker images for web/worker, reverse proxy, backups or license file. No public deployment, real email or payments.

## Release state

Internal alpha: not built. Web release candidate: not built. Native clients: not built. Public deployment and live payment activation: not authorized.
