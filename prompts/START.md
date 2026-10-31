# Start the implementation

You are implementing the product described by this repository's specification. Build working software, not a static mockup or a plan-only response. Quality is demonstrated by behavior, tests and visual review, not by the volume of code generated.

## First read

Read CLAUDE.md, README_START_HERE.md, PRD.md, docs/ROADMAP.md, docs/DECISIONS.md, and tasks/HANDOFF.md. Inspect tasks/backlog.json and the first ready task. Read focused technical documents for that task; do not load every source/reference into every session.

Inspect the current repository and git status. Preserve existing work. If application code exists, compare it with the requirements before scaffolding or rewriting it. Do not delete files or force-reset a branch to obtain a clean start.

## Establish the foundation

Execute the bounded P0 investigations: existing-solution reuse, supported dependency versions/advisories, verified guest-session scope, durable outbox/worker recovery, and the first real invitation design slice. Record the results in docs/DECISIONS.md.

Use the documented default stack unless concrete evidence requires a change. Pin a compatible stable set and lockfile. Add only necessary maintained dependencies. Explain material deviations and their impact.

Create a runnable local web/worker/database/email environment, actual migrations and real test harnesses. Implement the required application command contract. The commands in this package are requirements, not proof that scripts already exist.

## Work one task at a time

Select the earliest ready task whose dependencies are satisfied. State its feature IDs, affected files, risks and acceptance checks. Implement its full slice. A prerequisite may require a small piece of another module; record that explicitly and do not mark the other feature fully complete without its acceptance evidence.

Run the checks; inspect actual screens for UI work; fix failures. Use a scoped independent reviewer for privacy, auth, concurrency, payment and deployment changes. Record what was run and what remains blocked. Commit only relevant, reviewed work when repository policy permits.

Update the feature status, task evidence, progress and handoff. Continue through ready local tasks until a phase gate, a genuine unresolved dependency, a permission boundary, or a context checkpoint requires a stop. Do not stop after generating scaffolding and call the product complete.

External credentials or platform tools may be absent. Implement legitimate local behavior and adapter contracts, mark live verification blocked, and continue independent tasks whose dependency graph allows it. Never create fake successful email delivery, charges, partner orders, security review, native testing, or deployment evidence.

## Safety boundaries

No public deployment, repository publication, real bulk messages, live payments, paid subscriptions, destructive production actions, or app-store submission without explicit owner approval. No broad permission bypass flags. No secrets in prompts/commits. No copied Partiful assets or private API use.

## End-of-session output

Report accepted feature/task IDs, actual commands and exit outcomes, screenshots reviewed, remaining failures, any cost/security decision requiring the owner, and the next exact task/action. Save this to tasks/HANDOFF.md so a fresh session can continue without replaying the whole conversation.
