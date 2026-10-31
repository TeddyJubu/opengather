# Delivery sequence and phase gates

Do not estimate completion from token spend or elapsed agent runtime. Progress is accepted behavior with evidence. The phases define dependency order; they are not optional omissions.

| Phase | Main result | Gate evidence |
|---|---|---|
| P0 | Runnable foundation and verified technical decisions | Clean local startup; production build; real PostgreSQL tests; CI; deterministic seed; auth/guest-scope spike; original UI primitives; actual quality commands. |
| P1 | Polished invitation core, internal alpha | Host creates/publishes; guest opens on phone, verifies and performs basic RSVP; invitations arrive in local inbox; cohosts and privacy baseline work; owner reviews screenshots. |
| P2 | Correct attendance and privacy | Full capacity/waitlist/approval/questionnaire/poll/calendar/reminder suite, including concurrency and leak tests. |
| P3 | Communication, albums and expanded design | Real notification worker; safe upload/download pipeline; accessible discussion and theme flows; failures/retries demonstrated. |
| P4 | Persistent organizers, communities and discovery | Cross-space permissions, private linked-event behavior, message requests, public indexing and removal verified. |
| P5 | Ticketing with sandbox financial correctness | Replay/race/refund/cancellation/scanner tests; provider sandbox evidence; live-money activation remains separately approved. |
| P6 | Extended product breadth and portability | Cards, plans, recurrence, recap, optional auth, APIs and social experiments tested; partner blockers listed honestly. |
| P7 | Web release candidate | Independent security/accessibility review, performance report, fresh install/upgrade/restore, docs, license decision and reproducible release artifacts. |
| P8 | Real native clients | Native builds and device evidence for both platforms; API parity, permissions, notifications, deep links and store-readiness checklist. |

## Task workflow

`planned -> in_progress -> in_review -> done`.

`blocked` records a concrete unmet dependency, evidence, an owner, and the next unblocking action. `deferred` requires an explicit owner decision and remains outside completion. Blocked/deferred tasks cannot satisfy a gate automatically.

The supplied task ordering is conservative: small related feature batches, then a phase gate. Refine task size before implementation when a batch is too large, preserving stable feature IDs and updating dependencies/test mapping. Do not create thousands of tiny formatting tasks as a substitute for user-visible progress.

For repeated task failure: preserve the failing reproduction, inspect whether the specification or implementation is inconsistent, and record a proposed correction. Do not keep spending indefinitely without new evidence. Use independent review for auth, authorization, state transitions, payment and deployment code.

## Vertical-slice rule

A feature includes database changes, domain commands, permissions, accessible UI, failure states, worker/provider behavior where relevant, tests, and operating documentation. A button wired to a placeholder is not the vertical slice.

Security and operations are continuous. P7 requirements formalize the final audit; they do not authorize postponing authorization, anti-abuse, backups or logging until the end. New externally exposed capabilities must carry their own safeguards from the phase that introduces them.

## Human gates

Obtain owner judgment on the initial invite/editor/RSVP design before expanding the UI system. Obtain explicit approval before applying a project license for public release, publishing a repository, spending money, contacting real recipients, handling live money, making production infrastructure changes, or submitting native apps.

The agent may continue unrelated local tasks while an approval is pending, provided it does not conceal a dependency or mark the blocked feature complete. Do not ask the owner to resolve routine code choices that the documented defaults already settle.

## Suggested review allocation

Use the strongest available reasoning for architecture changes, privacy, concurrency, payment flows and final review. Smaller mechanical edits can use a less expensive capable configuration. Use fresh-context review where it adds independence; do not assume parallel agents automatically improve correctness.

No model name, token budget, wall-clock schedule, or completion date is promised here. Measure actual task outcomes and revise plans based on observed defects and external dependencies.
