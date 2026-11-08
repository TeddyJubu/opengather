# Cool Events: start here

This package specifies a full open-source alternative to the social event product category represented by Partiful. It is designed for implementation with Claude Code across many bounded sessions.

**It is a specification, not a runnable application.** The only executable supplied here is a specification consistency checker. Application commands described elsewhere must be implemented and verified during P0.

## Use this package

1. Extract this folder into a new project directory. Keep its directory structure. An existing repository may also be used, but the agent must inspect and preserve its work first.
2. Open Claude Code in that directory. Read `prompts/START.md`, or paste the startup instruction below.
3. Start with P0. Finish small, verified tasks in dependency order. Use `prompts/CONTINUE.md` for later sessions and `prompts/REVIEW.md` for an independent review.
4. Inspect real browser screenshots and exercise the product at each phase gate. Do not treat passing model-written tests as a substitute for product review.

```text
Read CLAUDE.md and prompts/START.md, then follow the startup workflow.
This is a full product program. Preserve its later-phase scope.
Implement the first ready task, verify it, and update the evidence and handoff.
Do not stop at scaffolding, fabricate test results, or deploy anything publicly.
```

You do not need to paste the entire specification into every session. `CLAUDE.md` is intentionally short; read the focused documents and requirement IDs relevant to the current task.

## Package map

| File | Purpose |
|---|---|
| `PRD.md` | Product intent, scope, architecture decisions, release boundaries, and acceptance policy. |
| `CLAUDE.md` | Persistent working rules for the implementation agent. |
| `docs/FEATURES.md` | 255 individually identified, testable product requirements. |
| `docs/FEATURE_COVERAGE.md` | Mapping from the preceding Partiful inventory to requirements and deliberate differences. |
| `docs/ARCHITECTURE.md` | Modular application, adapters, API boundaries, and durable background work. |
| `docs/DATA_MODEL.md` | Entities, constraints, ownership, and index design. |
| `docs/STATE_MACHINES.md` | Attendance, waitlist, checkout, refund, check-in, notification, and deletion behavior. |
| `docs/PERMISSIONS.md` | Roles, visibility, capability boundaries, and access revocation. |
| `docs/DESIGN_SPEC.md` | Original visual system, screen contracts, responsive behavior, and visual review. |
| `docs/SECURITY.md` | Threat model and concrete safeguards. |
| `docs/TEST_PLAN.md` | Acceptance tests, hostile cases, concurrency tests, and evidence requirements. |
| `docs/ROADMAP.md` | Nine ordered phases and their release gates. |
| `docs/INTEGRATIONS.md` | Provider capabilities, graceful degradation, costs, and external blockers. |
| `docs/OPERATIONS.md` | Self-hosting, delivery, backup, restore, observability, and incident procedures. |
| `docs/DECISIONS.md` | Defaults, unresolved implementation spikes, and decisions requiring owner approval. |
| `docs/SOURCES.md` | Official technical references and bounded competitor research. |
| `tasks/backlog.json` | Machine-readable tasks, dependencies, requirement mapping, and status. |
| `tasks/test-contracts.json` | Planned acceptance-test contracts, not implemented tests. |
| `tasks/PROGRESS.md`, `tasks/HANDOFF.md` | Initial progress and the next session's context. |
| `prompts/` | Start, continue, and independent review instructions. |
| `scripts/validate_spec.py` | Checks the specification's structure and traceability. |

## What counts as complete

An internal alpha is not the finished alternative. Web-complete means P0-P7 pass their gates; cross-platform completion also requires P8. Provider-dependent work can be blocked without blocking unrelated development, but blocked work is never silently counted as complete.

Live payments, paid messaging, production migrations, public publication, domain changes, app-store submissions, and legal commitments require explicit owner approval. No approval is implied by this PRD.

## Check this specification

```sh
python3 scripts/validate_spec.py
```

This command does not install dependencies or contact any service. Passing it does not establish that an application exists, runs, is secure, or meets its requirements.
