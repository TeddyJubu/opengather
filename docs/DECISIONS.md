# Decision log and unresolved implementation questions

Defaults below are proposed implementation instructions. They are not assertions about Partiful internals or promises that every chosen dependency will remain suitable.

## Accepted defaults for local implementation

| ID | Decision | Rationale and revisit trigger |
|---|---|---|
| ADR-001 | Modular TypeScript application with dedicated worker, not microservices. | Keep one domain model and transactional boundaries. Revisit only for measured operational isolation needs. |
| ADR-002 | PostgreSQL is the transactional source of truth. | Attendance, inventory, identities and permissions are relational. No separate cache is authoritative for seats. |
| ADR-003 | Next.js web first; shared domain API; Expo native later. | Deliver the invitation experience before duplicating clients. Revisit only after a documented compatibility issue. |
| ADR-004 | Email-first verified guest access. | Removes mandatory paid SMS and minimizes onboarding. Strong guest scope must be proved in P0. |
| ADR-005 | SMTP/private local storage baseline; optional provider adapters. | Enables actual self-hosting without mandatory SaaS accounts. |
| ADR-006 | pg-boss plus durable outbox, with idempotent handlers. | Avoids introducing Redis just for jobs; external side effects remain at-least-once/unknown-aware. |
| ADR-007 | Strict whole-party FIFO waitlist. | Predictable fairness; disclose head-of-line blocking and audit manual changes. |
| ADR-008 | Approval before payment by default. | Avoids expiring holds while organizers deliberate. Optional capture flow requires separate proof. |
| ADR-009 | One admission credential per attendee ticket. | Supports partial-party arrivals and atomic scanning. |
| ADR-010 | No privacy bypass for subscribers. | Host permissions apply equally; customization remains open source. |
| ADR-011 | No mandatory AI feature or model runtime. | AI assists development, not a requirement to operate invitations. |
| ADR-012 | English-first, locale-aware, timezone-correct. | Avoid premature full translation while preventing hard-coded assumptions. |
| ADR-013 | Conservative staged delivery, full target retained. | Internal alpha and web-complete are distinct labels. |

## Bounded P0 investigations

The agent must record sources, supported versions, findings, test evidence and a decision. Do not spend indefinite sessions comparing stacks after these are resolved.

1. **Fork versus build:** Inspect the actual current source, licenses, tests, maintenance/security activity and architecture of the referenced alternatives. README-level research in this package is insufficient to endorse a fork. Default is an independent implementation using mature libraries; change only if reuse demonstrably satisfies architecture/scope and license needs. No copied code without provenance.
2. **Dependency compatibility:** Pin maintained stable Next.js/React, Node LTS, PostgreSQL, Drizzle, auth, job queue, UI and test versions after checking actual compatibility and advisories. Do not choose a prerelease merely because it is newer.
3. **Guest auth scope:** Build a small real verification/session test. Prove a guest internal identity cannot access full-account or other-event capabilities. Use supported library extensibility, not custom cryptography. Record any UX/implementation constraint.
4. **Durable jobs:** Prove business commit/outbox dispatch/retry recovery with a worker crash. Pick supported pg-boss transaction/connection integration or the explicit outbox dispatcher; no undocumented internal APIs.
5. **Design slice:** Implement one real mobile invitation/editor/RSVP flow with original assets and obtain a visual review before expanding themes/screens. *Moved to P1-T05 by change CC-001 (2026-11-02); the requirement is unchanged.*

## Owner decisions before external activation

- **Public name:** OpenGather is a working name. Domain/trademark availability has not been checked.
- **License:** AGPL-3.0-only is the recommendation for code; owner confirms before publishing. Include the actual approved license text and compatible notices in the implementation repository. Choose documentation/artwork licensing deliberately. This package does not apply a license on the owner's behalf or provide legal advice.
- **Hosting:** Choose an actual server/account, domain, operator contact and support policy. No deployment target is preauthorized.
- **Payments:** Choose legal seller/platform model, eligible provider account, country/currency, refund terms, taxes and dispute responsibilities. Sandbox work is not live-money approval.
- **Messaging:** Confirm senders, allowed regions, budgets, opt-out policy and provider access before real sends.
- **Social experiments:** Approve age/consent/safety policy before enabling romantic-interest functionality.
- **Native publication:** Approve developer accounts, app identity, privacy disclosures, entitlements and store submissions.

## Decisions recorded during P0-T01 (2026-10-31)

| ID | Decision | Evidence and revisit trigger |
|---|---|---|
| ADR-014 | Dependency set pinned per docs/VERSIONS.md: Node 26.13.0 LTS, Next 16.4.3, React 19.3.1, PostgreSQL 18.6, Drizzle 0.45.4, pg-boss 12.38.0, TypeScript **6.0.3**. Versions newer than 7 days are refused by `minimumReleaseAge`. | TypeScript 7.0.2 is rejected because typescript-eslint 8.72 supports only `<6.1.0`. Drizzle 1.0 is still RC. Revisit both when they reach stable support. Investigation 2 is resolved. |
| ADR-015 | Workspace packages ship TypeScript source. The worker runs it directly with Node 26 type stripping (`erasableSyntaxOnly`); Next transpiles the packages. | No tsx or worker build step. Revisit if a dependency needs non-erasable syntax or production images need precompiled output. |
| ADR-016 | Application tables use reviewed Drizzle SQL migrations. pg-boss installs and upgrades its own `pgboss` schema through its supported `start()` migration. Only the worker runs pg-boss supervision and cron; the web only enqueues. | Upgrades to pg-boss must be tested against a restored copy of the database. |
| ADR-017 | `OPENGATHER_MODE` (development, test or production) is separate from `NODE_ENV`, because `next start` always sets `NODE_ENV=production`. An unset mode resolves to production unless `NODE_ENV` is `development` or `test` (amended at P0-GATE: previously only `NODE_ENV=production` did, so a bare `node src/main.ts` ran in development mode; the worker's dev script now sets `NODE_ENV=development`). A production build **refuses** development mode. Test mode is allowed only with `OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD=1`, which only the e2e suite sets. Local modes get loopback defaults; production requires every setting explicitly. A second e2e server runs in real production mode to prove `/system` returns 404 and leaks no status data. | Diagnostics (`/system`, diagnostic email) are allowed only outside production until an operator role exists. |
| ADR-018 | FND-003 is enforced by ESLint. `no-restricted-imports` blocks package names, relative paths into `packages/*/src`, and `@/server/runtime` (with or without an extension) from UI code. `no-restricted-properties` blocks `.db` access in web UI and the worker, and `no-require-imports` blocks `require()`. Within that rule set: web code outside `apps/web/src/server` cannot import the domain, database, queue or mail packages. Every `src/server` module imports `server-only`. Domain code cannot import a framework or a concrete adapter, and worker code cannot query the database directly. | `tests/architecture.unit.test.ts` proves each rule rejects a violation and that the source tree is clean. |
| ADR-019 | The diagnostic email holds no business state, so it enqueues a pg-boss job directly; the response means "job committed". Business commands with external effects will use the transactional outbox. | Investigation 4 is resolved by ADR-023; business commands enqueue through `Runtime.transaction`. |
| ADR-020 | CI is one GitHub Actions job running the same `pnpm quality:check` as local, plus a dependency review on pull requests: `scripts/osv-diff.mjs` scans the base and head lockfiles with digest-pinned OSV-Scanner and fails on any vulnerability the pull request adds, failing closed on scanner errors. GitHub's `dependency-review-action` was dropped because it needs Advanced Security on a private repository. The token has `contents: read`; credentials are not persisted; actions are pinned by commit SHA; Prettier formats code but leaves the specification documents and tracker as delivered. | Validated with actionlint, `tests/osv-diff.int.test.ts` and a hosted PR run (actions run 41245339700). Findings are keyed by package version, so a second vulnerable copy counts as new. Vulnerabilities already on `main` are left to `pnpm audit:deps` and upgrades. Accepted: a pull request can edit the workflow and this script, like any check it runs; only branch protection with required checks closes that, and it is not yet configured. Revisit GitHub's action if the repository becomes public. |
| ADR-021 | Done-task proof is the task's own passing `verify:task <ID>` command plus its report path. Contracts declare `layer_coverage` per required layer (tests, or a written waiver). `verify:task` fails on skipped, empty or uncollected test files. | Enforced in `scripts/validate_spec.py` and `scripts/verify-task.mjs`; corrupted-fixture tests in `tests/tracker.int.test.ts`. |
| ADR-022 | `docs/THREAT_MODEL.md` (FND-006) maps each sensitive area to owning features and named tests. An area's status must change once any owning feature starts. | `tests/threat-model.unit.test.ts`. |

## Decisions recorded during P0-GATE (2026-11-02)

| ID | Decision | Evidence and revisit trigger |
|---|---|---|
| ADR-023 | Investigation 4 (durable jobs) resolved: **the pg-boss job table is the outbox.** A business command writes its rows and enqueues its jobs in one Drizzle transaction through pg-boss's supported `fromDrizzle(tx, sql)` adapter (`Runtime.transaction`), so a job exists exactly when the business change committed. Handlers are at-least-once and must be idempotent on a business key. A worker that dies mid-job is recovered by pg-boss supervision: the claim expires after the queue's `expireInSeconds`, the job moves to retry, and another worker runs it. No separate outbox table or dispatcher. | `tests/outbox-crash.int.test.ts`: commit, rollback, a SIGKILL before commit (no row, no job), and a SIGKILL mid-handler (job retried by a surviving worker; two attempts, one effect). The negative control (enqueue outside the transaction) fails 3 of 4. Recovery latency is `expireInSeconds` (default 900s) plus up to `superviseIntervalSeconds` (60s): set `expireInSeconds` per queue to the handler's real bound. Notification records (CLAUDE.md "a notification is a durable logical record") remain domain rows written in the same transaction. Revisit if a job must be visible before commit or pg-boss drops `fromDrizzle`. |
| ADR-024 | Investigation 3 (guest auth scope) resolved with **Better Auth 1.7.13 email OTP plus supported extension points only.** User `kind` (`guest` until an explicit claim) and session `scope`/`eventId` are `additionalFields` with `input: false`. A `databaseHooks.session.create.before` hook sets `scope = account` only for an account identity signing in without an invitation; the invitation path (`guestEventId`) always yields a guest session for that one event, even for an account holder. A `hooks.before` middleware refuses every endpoint except get-session, sign-out and the OTP pair to a non-account session: deny by default. The application policy (`sessionCan`) reads the scope; event admission is still checked separately. | `tests/guest-auth-scope.int.test.ts` (12 tests, real PostgreSQL and HTTP through `auth.handler`). Without the middleware, a guest session can call update-user, change-email and delete-user (7 tests fail), so enabling the plugin alone is unsafe. Constraints for P1-T01: one session cookie per browser, so a host who verifies through their own invitation narrows their session (offer "continue as account" instead); the middleware adds one session read per auth request; tables move into reviewed Drizzle migrations; the spike stays in `tests/fixtures/guest-auth/` until then. Re-check advisories before every Better Auth upgrade (docs/VERSIONS.md). |
| ADR-025 | Investigation 1 (fork versus build) resolved: **independent implementation, no code reused.** Convite has no tests and leaks guest contact data; Cactoide has no tests, racy capacity and no time zones; Hi.Events is PHP/Laravel ticketing with a Section 7(b) "Powered by Hi.Events" footer requirement, proprietary `ee/` features and a generative-AI dependency; Gathio is MongoDB. | `docs/investigations/fork-vs-build.md` (exact SHAs, sources, method). Any later copied code needs file-level provenance, original notices and a license-compatibility check. |
| ADR-026 | Every response carries a baseline CSP (`frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. | `e2e/production.e2e.ts`. Script and style sources need per-request nonces for Next's inline scripts; add them with the first user-content feature (docs/SECURITY.md XSS row). |

Bounded P0 investigations: 1, 2, 3 and 4 are resolved (ADR-025, ADR-014, ADR-024, ADR-023). 5 (design slice) moved to P1-T05 by owner decision (change CC-001 below); it no longer blocks P0-GATE.

The spec validator (`scripts/validate_spec.py`) now skips `node_modules`, `.next` and `artifacts` when checking Markdown links. Vendored package READMEs are not specification documents. The checks on specification files are unchanged.

## Change control

A requirement may change when its acceptance criteria are contradictory, unsafe, unsupported or no longer valuable. Record the problem, evidence, proposed behavior, affected IDs/tests, migration impact and owner decision where scope changes materially. Never erase the original requirement silently or relabel a blocked feature as delivered.

Keep this log compact. The current decision belongs here; the full debugging transcript does not.

| ID | Change | Problem and evidence | Affected IDs and tests | Owner decision |
|---|---|---|---|---|
| CC-001 | Bounded P0 investigation 5 (design slice) moves from P0-GATE to the first P1 slice where the mobile invitation/editor/RSVP flow exists: P1-T05, before the theme set expands (EVT-006). The requirement text above is unchanged. | A real flow needs P1 scope (AUTH-001..003, EVT-001..006), and the visual review is a human gate. The P1 exit criterion (docs/ROADMAP.md) already requires the owner's screenshot review, so P0 needs no throwaway prototype. | P0-GATE blocker removed. P1-T05 gains an `owner_review: investigation-5` criterion, which `verify:task` holds open until an `owner_review` evidence entry is recorded (tests/tracker.int.test.ts). No migration impact. | Project owner chose "Move it to P1", recorded 2026-11-02. |
