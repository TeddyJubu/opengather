# Verification and release test plan

No application tests have been run as part of writing this specification. `tasks/test-contracts.json` contains planned checks. The implementation agent must turn those contracts into executable tests and record real outcomes.

## Verification layers

| Layer | Purpose | Required approach |
|---|---|---|
| Static | Type safety, lint, forbidden boundaries, secret detection | Strict TypeScript; no unexplained suppressions or unsafe casts; domain package cannot import UI/provider implementations. |
| Unit | Pure rules and transitions | Deterministic clocks and IDs; table-driven edge cases; exact assertions rather than broad snapshots. |
| Database integration | Constraints, isolation, transactions, migrations | Real PostgreSQL; independent connections; run the production command path; no SQLite substitute. |
| Adapter contract | Retry, timeout, capabilities, failure mapping | Deterministic local fakes plus genuine provider sandbox checks where available; separate their results. |
| API/authorization | Every route, object and action scope | Allowed and denied cases with multiple actors, spaces and stale/revoked grants. |
| End-to-end | Real user workflows | Playwright browser actions against a real app/database/worker/local mail service. |
| Visual/accessibility | Actual rendering and usable interaction | Screenshots, axe, keyboard, screen reader, zoom, motion reduction and owner review. |
| Operational | Install, upgrade, restore, recovery | Start from a fresh environment; restore into a different database/storage location. |
| Native | iOS/Android parity and device permissions | Real native builds, emulator/simulator coverage plus representative physical-device evidence. |

Tests must use artificial identities and content. Never send invitations to real contacts, charge real money, or import private user data during ordinary test runs.

## Required application commands

P0 must create these commands and make them do the stated work. They are not implemented by this specification.

| Command | Contract |
|---|---|
| `pnpm dev` | Starts the development web/worker processes after documented local dependencies are ready. |
| `pnpm build` | Production build for web and worker, with validated configuration boundaries. |
| `pnpm lint` | Lint and architectural boundary checks. |
| `pnpm typecheck` | Strict checks across included workspace packages. |
| `pnpm test:unit` | Deterministic unit suite. |
| `pnpm test:integration` | Real PostgreSQL and worker/adapter integration suite with isolated fixtures. |
| `pnpm test:e2e` | Core browser workflows, failure states and permissions. |
| `pnpm test:a11y` | Automated accessibility checks for the current screen inventory. |
| `pnpm quality:check` | Runs required static, unit, integration and end-to-end checks for the implemented phase, not a shell echo. |
| `pnpm verify:task -- TASK_ID` | Resolves the task's actual test paths and reports passed/failed/blocked checks with exit codes. Missing mandatory tests fail. |
| `pnpm test:load` | Added before P7: repeatable load/concurrency scenarios and metrics. |
| `pnpm test:restore` | Added before P7: isolated restore and integrity checks, never destructive production testing. |
| `pnpm test:native` | Added in P8: documented platform-specific native checks; unavailable platforms report blocked. |

The quality suite grows with the implementation. Future unimplemented modules do not force P0 tests to be permanently red, but implemented/current-task requirements cannot be silently excluded. Phase gates require all preceding applicable modules. Mark external sandbox tests blocked when credentials are absent; never replace their results with a mock pass.

## Named high-risk scenarios

| Test ID | Setup/action | Required result |
|---|---|---|
| SEC-01 | Substitute another event/organization ID on every protected route as guest, host and staff. | Denied with no private fields and no writes. |
| SEC-02 | Search every unauthorized response surface for fake venue/contact/answer markers. | No marker in HTML, JSON, server-component payload, OG, feed, cached response, email preview, export or logs. |
| SEC-03 | Remove a guest while their tab, calendar feed, media export and notification job remain active. | Future access denied; export/delivery rechecks policy; signed-link residual lifetime bounded and documented. |
| SEC-04 | Reuse an invitation token as a role grant, guest session, ticket, or another recipient's identity. | Rejected without consuming unrelated grants. |
| SEC-05 | Submit malicious description HTML, URL protocols, formula CSV cells, SVG and oversized/decompression-bomb media. | Safe rejection/sanitization, no execution, resource bounds upheld. |
| SEC-06 | Trigger OTP resend/verify and invitation bursts from shared and varied identities. | Shared limits enforced; no enumeration or unbounded spend; legitimate recovery remains possible. |
| RSV-01 | Capacity 1, 100 simultaneous independent verified Going requests, released from a synchronization barrier. | Exactly one confirmed seat; others waitlisted/conflicted; counter equals actual confirmed seats. |
| RSV-02 | Capacity 10, mixed parties totaling more than 10, simultaneous retries with repeated keys. | Sum confirmed plus active holds never exceeds 10; no duplicated participants/allocations. |
| RSV-03 | Existing party of 2 increases to 4 when only 1 seat is available. | Original 2 seats remain; increase fails or requires explicit alternative choice. |
| RSV-04 | First waitlisted party needs 3 seats, only 2 become free. | No automatic skip; explicit host reprioritization is audited. |
| RSV-05 | Approval, withdrawal, deadline crossing and duplicate promotion jobs race. | Correct eligibility, no admission after closure, withdrawal allowed, counters consistent. |
| RSV-06 | Disable plus-ones after valid existing bookings. | Existing allocation preserved unless host explicitly changes it; new excess additions rejected. |
| CAL-01 | Reschedule/cancel just before a reminder is claimed by a worker. | Current revision/policy checked; stale reminder suppressed; replacement deduplicated. |
| CAL-02 | Dhaka, New York DST spring gap/fall overlap, all-day, TBD and cross-midnight events. | Explicit correct stored/displayed time semantics; no invented date or double reminder. |
| CAL-03 | Concurrent poll finalization and recurrence regeneration. | One selected result; no duplicate occurrences; vote does not imply unwanted admission. |
| JOB-01 | Crash after transaction commit but before queue publication. | Outbox eventually dispatches committed work; no acknowledged command lost. |
| JOB-02 | Crash after provider accepted email but before local success persisted. | Retry policy handles unknown outcome honestly; no false delivery guarantee or unlimited duplicate sends. |
| PAY-01 | Browser visits checkout-success URL without a valid successful payment. | No ticket or confirmed paid admission issued. |
| PAY-02 | Replay the same valid payment webhook 1,000 times and deliver lifecycle events out of order. | One financial state transition/issuance per entitlement; no regression or duplicate refund. |
| PAY-03 | Send valid-looking event for another connected account or environment. | Rejected or quarantined; no cross-account ticket created. |
| PAY-04 | Exhaust last seats and capped promotion concurrently across multiple checkout requests. | Neither seat nor promotion usage oversubscribed. |
| PAY-05 | Provider session creation succeeds but response is lost. | Stable idempotency key recovers the same session; no second payable checkout. |
| PAY-06 | Local hold expires while provider remains payable; late success arrives after a network partition. | Inventory not prematurely reused; contradictions reconciled; no oversell or false success. |
| PAY-07 | Cancel event while payment is completing; process duplicate cancellation/refund jobs. | No new admission, one tracked refund intent per refundable item, final state confirmed by provider. |
| PAY-08 | Approve after an authorization has expired. | No invalid capture/admission; guest receives a new valid payment path. |
| PAY-09 | Partial order refund, failure/unknown refund response, and retry. | Nonrefunded tickets stay valid; refunded tickets void; counters/financial records remain consistent. |
| TKT-01 | Two devices scan the same credential concurrently. | One success, one already-admitted result; one active admission record. |
| TKT-02 | Scan refunded, removed, canceled or wrong-event ticket; revoke staff mid-session. | Denied with limited details; no unauthorized admission. |
| TKT-03 | Group order arrives separately; undo one attendee's check-in. | Correct independent admission and audited undo; other attendees unaffected. |
| SOC-01 | Two users share a private event but viewer lacks disclosure permission. | No leaked event title, venue, member list or inferential shared-event hint. |
| SOC-02 | Block sender during queued DM/nudge delivery. | New delivery suppressed; existing history follows documented policy. |
| SOC-03 | Private community embeds public and private events with different owners. | Community membership never elevates event privileges. |
| EXT-01 | Partner ordering API is absent or returns timeout. | Supplies list still works; no fake order number, payment, or delivery confirmation. |
| OPS-01 | Restore prior backup after users were deleted after the snapshot. | Apply deletion/revocation ledger before exposure; no resurfaced erased account or re-sent stale invitations. |
| OPS-02 | Upgrade from prior release with queued jobs and old browser assets. | Compatible migration and job handling; clear restart/rollback policy; no schema-loss shortcut. |
| NAT-01 | Deny camera, contacts and notifications, then revoke permission in OS settings. | App remains usable with manual alternatives; no unauthorized import or crash. |
| NAT-02 | Open private deep link logged out and resume after process death. | Supported auth flow; no private cache leak or accidental duplicate mutation. |

Repeat concurrency cases across more than one app process. A single process with sequential mocked promises does not test database concurrency.

## Performance acceptance protocol

Use a documented reference environment, initially 4 vCPU and 8GB RAM for application plus PostgreSQL, with storage and network characteristics stated. Seed at least 10,000 events, 100,000 participations, and realistic message/media metadata. This is a benchmark fixture, not a promised hosting capacity.

Run a 15-minute steady test with 100 active simulated users over a realistic read/write mix, plus distinct high-contention last-seat tests. Report p50/p95/p99, error rate, database pool wait, queue lag, CPU/memory and exact dataset. Initial targets: ordinary server reads p95 below 400ms, writes below 750ms, and unexpected errors below 1%, excluding external-provider time; contention cases prioritize correctness over this latency target.

Measure guest-facing mobile LCP at or below 2.5s, INP at or below 200ms and CLS at or below 0.1 under a recorded profile. Distinguish controlled lab results from field measurements. Lighthouse alone cannot prove all real-user metrics. Publish actual results and regressions, not only a score.

## Evidence and completion policy

For each feature, record requirement ID, test path/case ID, expected/actual result, timestamp, environment, command, exit code, and commit/diff. For visual features, add screenshot paths and a written review of visible defects/fixes. For live integrations, record mode and redacted provider result without secrets.

Domain/state-machine branches should have strong coverage, but numerical coverage alone never passes a requirement. Test the harmful counterexample. A reviewer should try to break privacy, concurrency, and error handling independently of the implementation prompt.

All critical scenarios relevant to the current phase must pass. No skipped required case, unresolved critical/high exploitable defect, inaccessible primary journey, or untested restore is permitted at web release. A human must review actual product behavior before public publishing or money handling.
