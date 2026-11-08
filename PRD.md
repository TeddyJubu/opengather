# Cool Events: product requirements document

**Working name:** Cool Events. This is not a cleared product name or an existing repository.

**Owner:** Teddy. **Prepared:** 2026-10-31. **Specification version:** 1.0.

**Audience:** Claude Code as implementation agent; a human product owner and reviewer.

**Status:** Implementation specification only. No application, deployment, integrations, security certification, or passing product tests are delivered by this document.

## 1. Product decision

Build an independent, open-source, self-hostable social event platform. Its central experience is an expressive invitation that people can open on a phone and respond to without installing an app. Around that core, deliver dependable hosting tools, guest communication, shared photos, scheduling, communities, discovery, ticketing, cards, lightweight plans, and native clients.

This is a full product program, not a landing-page prototype. The phases below are a delivery sequence, not permission to quietly remove the later features. A polished narrow release is useful during development, but it must not be labeled full parity.

Use one modular TypeScript application with a separate worker process and PostgreSQL. Build the responsive web application first, then native clients over the same domain API. Keep basic operation independent of commercial authentication, SMS, mapping, storage, analytics, and payment accounts.

The recommended defaults are implementation decisions, not statements about Partiful's internal architecture. Relevant external documentation is indexed in `docs/SOURCES.md`.

## 2. What success means

A host creates an attractive event, selects privacy rules, sends invitations, sees accurate attendance, communicates changes, and keeps the photos together. A guest understands the invitation, trusts the privacy behavior, responds quickly, receives useful reminders, and can change their response. A recurring organizer can maintain an identity and community. A self-hoster can install, upgrade, back up, and restore the system without asking its original author for help.

A ticket buyer receives valid admission only after a committed free order or confirmed payment. A door volunteer can admit that ticket once without gaining access to private contact data, event settings, or revenue. An operator can detect failures and stop expensive or unsafe operations.

### Proposed product targets

These are acceptance targets to measure, not performance claims already demonstrated.

| Goal | Target and measurement |
|---|---|
| First event | A new host can publish a basic event in three minutes in a moderated usability test, excluding email delivery delay. |
| Guest response | A returning verified guest completes a normal RSVP in under 30 seconds; a new guest has a clear verification flow. |
| No forced installation | Invitation viewing, RSVP, questionnaire, ticket retrieval, and card viewing work in supported mobile browsers. |
| Attendance correctness | No overselling or duplicate admission in the specified concurrent-write tests. |
| Privacy correctness | No unauthorized venue, guest contact, questionnaire answer, private media, or private message appears through any tested surface. |
| Recovery | A clean restore reproduces database/media consistency and resumes durable work without losing acknowledged commands. |
| Usability | No unresolved high-severity usability issue in create, invite, RSVP, cancel, checkout, or check-in journeys. |
| Portability | A self-hosted deployment works with local storage and SMTP; optional providers are replaceable adapters. |

Measure activation, successful RSVP completion, repeated hosting, reminder failure, check-in conflicts, and moderation workload using aggregated first-party metrics. Do not install advertising analytics, session replay, or cross-site tracking by default.

## 3. Users and important journeys

### Personal host

Creates a birthday, dinner, housewarming, game night, or meetup. Needs attractive design, simple sharing, predictable guest counts, plus-one controls, reminders, and photo sharing. Should not encounter payment onboarding or organization setup unless they choose those features.

### Guest without an account

Arrives through a shared or direct invitation. Views only the permitted preview. Verifies an email address when required, RSVPs, answers optional questions, and receives a limited management session. Creating a reusable account is offered after the successful RSVP, not required as a separate ceremony.

### Returning member

Keeps upcoming plans in a dashboard and calendar, manages notification preferences, discovers permitted shared-event connections, joins communities, and uses direct messages with consent controls.

### Organization or community organizer

Separates a public organizer identity from their private account. Delegates event work, runs recurring gatherings, posts announcements, manages a community, and optionally sells tickets. A community administrator does not automatically gain control over a separately owned event.

### Door staff

Uses an event-scoped check-in screen, online scanner, or name lookup. Cannot edit the event, read questionnaire answers, export contacts, issue refunds, or see unrelated events.

### Self-hoster and moderator

Installs the platform, chooses signup rules and providers, sets resource limits, handles reports, observes queue failures, restores backups, and reviews upgrades. Operator access to private content must be reasoned, scoped, and audited rather than an invisible universal browsing permission.

## 4. Scope and release boundaries

### P0: Foundation

Repository structure, pinned dependencies, safe local environment, database migrations, domain boundaries, design primitives, authentication spike, deterministic fixtures, CI, and specification traceability. End with a real runnable thin slice, not dozens of empty modules.

### P1: Invitation core

Accounts and scoped guests, drafts, event pages, basic theme design, publishing, invitation links, email invitations, cohosts, cancellation, dashboards, and history. Implement minimal working RSVP within the core demonstration, then complete its advanced business rules in P2. P1 is internal alpha, not a safe public launch for arbitrary crowds.

### P2: Reliable hosting

Complete event privacy controls, passwords, guest lists, plus-ones, approval, atomic capacity, waitlists, questionnaires, scheduling polls, calendar feeds, configurable reminders, exports, and basic free-event check-in.

### P3: Communication and expressive design

Broadcasts, comments, mentions, notifications, album uploads and exports, secure media processing, expanded original themes, effects, profile customization, and reusable design presets.

### P4: Groups and discovery

Organizations, community memberships and rooms, public event search, organizer following, Interested, mutually permitted social connections, and direct-message requests.

### P5: Ticketing

Free and paid ticket tiers, checkout reservations, discounts, approved provider onboarding, verified webhooks, reconciliation, refund workflows, ticket wallets, staff access, and atomic scanning. Sandbox completion and permission to transact live are separate gates.

### P6: Broader parity and improvements

Cards and co-signing, group plans, recurrence, recaps, advanced account options, selective social experiments, privacy-safe pre-RSVP preview, shared supplies, optional delivery adapters, and portability APIs. Provider-gated partner functionality is explicitly blocked when credentials or a viable API are unavailable.

### P7: Release qualification

The security, accessibility, operations, and performance work starts in P0 and continues in every phase. P7 is the final independent review, restore rehearsal, upgrade validation, documentation completion, and release-candidate gate, not the first time these concerns are considered.

### P8: Native clients

Native iOS and Android clients using the established API. Implement core and extended journeys, native contacts selection, camera scanning, push, sharing, and permitted appearance customization. Browser device emulation does not count as native testing.

**Web-complete scope:** P0-P7, subject to documented external blockers. **Full cross-platform scope:** P0-P8. Neither label may conceal failed acceptance criteria. Native store release, paid services, and public publishing require the owner's authorization.

### Explicit exclusions from the initial program

Do not build an advertising marketplace, custom payment processor, bespoke cryptographic authentication protocol, cross-instance federation, seat-map designer, full video-conferencing system, or generative-AI dependency. Do not scrape or import Partiful accounts, copy its branding/assets, reverse-engineer private APIs, or claim affiliation. Do not add a subscription paywall to basic self-hosted functionality.

An AI event-description helper is not required. This product needs dependable invitations more than another text-generation box.

## 5. Relationship to the preceding Partiful inventory

The earlier inventory is a scope input, not a substitute for verification. This package rechecks representative official pages and technical documentation but does not claim an exhaustive audit of every Partiful screen, rollout, commercial limit, or help article.

The coverage matrix in `docs/FEATURE_COVERAGE.md` assigns each feature family to implementation requirements and records intentional differences. In particular:

- Use email-first authentication so a self-hosted instance does not need an SMS bill. Optional verified phone login and SMS delivery remain in scope.
- Offer expressive themes and profiles in the open-source edition instead of duplicating a premium subscription restriction.
- Never sell a privacy bypass. Guest-list and venue previews obey the host's policy for everyone.
- Use one credential per ticket for reliable partial-party arrival rather than requiring a single shared order QR.
- Default to approval before payment rather than holding a card authorization indefinitely.
- Offer configurable reminder schedules, reusable guest groups, and recurrence as deliberate improvements.
- Use official messaging providers or share-sheet handoffs. Automated iMessage delivery and personal WhatsApp-account automation are not promised.
- A collaborative supplies list is implementable without a partner. A real combined shopping/delivery service is a separate provider-gated integration.

## 6. Functional requirements and source of truth

`docs/FEATURES.md` and `tasks/features.json` contain 255 numbered requirements across 25 modules. Every requirement has an observable acceptance condition. `tasks/backlog.json` maps them to work packages, dependencies, and evidence requirements. The prose below defines cross-cutting behavior that individual features must preserve.

### Identity and access

A user account is different from a guest participation record. The guest flow may be passwordless and low-friction without pretending an unverified name is an authenticated identity. A shared event link grants only event viewing according to policy. A direct invitation identifies an intended recipient but does not authenticate that recipient. Account claims, refunds, ticket retrieval, and changes to an existing participation record require appropriate verification.

Email codes, magic links if later enabled, and session handling should use a supported authentication library. Guest capabilities are narrowly scoped, revocable credentials with purpose, event, subject, and expiration. GET requests from email scanners must not consume a login or irreversibly change an RSVP.

The default guest flow verifies email before final admission. An explicitly enabled name-only mode may be added for free low-risk gatherings, but its weak identity must be clearly disclosed and it cannot authorize financial actions, private social identity claims, or account linking.

### Event access and privacy

Define three separate concepts: discoverability, ability to view a page, and ability to attend. `public`, `unlisted`, and `invite_only` are not synonyms for admission. Unlisted means a link can be forwarded. Invite-only means a verified matching recipient or explicit authorized member must be present. A password adds a gate; it does not replace recipient verification where required.

Store exact venue and online meeting credentials separately from a coarse public area. Default exact venue access requires confirmed admission. A pending applicant, a waitlisted guest, and a person who declined do not receive it. Host-only guest lists, anonymized lists, and hidden counts are distinct settings.

Apply the same policy to HTML, API responses, React payloads, media, share previews, image metadata, notifications, calendar feeds, search indexes, exports, logs, and realtime delivery. Hiding a button or blurring an address in CSS is not authorization.

### Attendance and capacity

Intent, moderation, seat allocation, payment, and check-in are separate state dimensions. A single overloaded RSVP status must not represent all of them. The authoritative transitions are in `docs/STATE_MACHINES.md`.

A free-event Going party requires `1 + plus_one_count` seats. Maybe, declined, and pending approval do not consume seats. Every allocation and release is transactional. A rejected attempt to increase party size preserves the existing confirmed reservation.

A waitlist is FIFO by the time a request becomes eligible. A previously declined guest does not keep an ancient priority timestamp. Strict FIFO does not skip an oversized party automatically. A host can make an audited queue-order exception, never silently exceed capacity. Closing RSVPs stops admission and promotions but does not trap someone in a commitment they cannot withdraw from.

### Communication

All notifications begin as durable logical notification records. Channel sends are attempts attached to those records. Authorization, suppression, current event state, and schedule version are checked again at execution time. A scheduled job is not proof that a message was delivered.

Announcements support recipient preview and segmentation. Unsent scheduled messages can be edited. A message already in another person's inbox cannot be recalled, even if removed from the event feed. SMS and WhatsApp are optional capabilities with explicit budgets. No implicit purchase, top-up, or channel fallback that creates new charges is permitted.

### Media

Uploads are untrusted until validated and processed. Store originals outside the public web root, strip sensitive metadata from every served/downloadable image, produce bounded variants, and serve them through permission-aware access. An album export is an asynchronous job with quotas, expiry, and an authorization recheck at download.

Moderators can remove abusive content. Removing membership prevents new authorized access; the system must not claim it can retract files already downloaded by a recipient. A short-lived signed URL has a bounded residual-access window, documented explicitly.

### Communities and social interaction

An organization is an ownership and management identity. A community is a membership and conversation space. They may be linked, but they are different models. An event linked to a community retains its own privacy and management rules.

Shared-event social connections are opt-in and permission-filtered. Do not expose the existence of private events through profile counts, mutual lists, search suggestions, or an anonymous-interest hint. New direct contacts begin as message requests with limits and blocking. Reporting should reveal only the selected content and necessary context to the reviewer.

### Ticketing and money

Free RSVP mode and ticketed mode are distinct event admission modes. After admissions or sales exist, changing mode requires an explicit safe migration and cannot silently reinterpret records.

For paid tickets, calculate a server-side immutable quote. Reserve event and tier inventory in the database before opening checkout. Payment success from a client redirect is never authoritative. Verify provider state, issue tickets idempotently, and reconcile uncertain transitions. All monetary amounts use integer minor units with a currency exponent; do not assume every currency has two decimals.

The default approval flow is application, approval, time-limited checkout offer, verified payment, ticket issue. A manual authorization/capture variant is enabled only when the provider supports the intended method and expiry handling is implemented. Stripe documents finite authorization windows; no indefinite hold should be invented [S08].

For a public multi-organizer platform, use an appropriate connected-account design rather than collecting every organizer's money under one unrelated merchant account [S07]. Provider country eligibility must be checked at setup. The Bangladesh-based owner must not be assumed eligible for a Stripe merchant account or connected-account arrangement merely because the code supports Stripe [S09].

Refund requested, refund pending, and refunded are different states. Cancellation blocks new admission immediately and queues financial work. It must never display 'everyone refunded' before provider confirmation. Never claim automatic tax compliance, guaranteed payout timing, or a complete legal review.

### Cards, plans, and experimental features

Cards are a separate content type with recipient and contributor capabilities. Contributors may sign but not seize ownership. Group plans have collaborative editing without RSVP, but retain an accountable owner and change history.

Recurrence creates independent event occurrences with stable identifiers. Time-zone rules are preserved. Social-interest experiments are disabled by default and restricted to consenting eligible adults. They cannot reveal anonymous senders through counts, shared-event details, or notification timing tricks deliberately added to the UI.

## 7. UX requirements

The event invitation is the primary product surface, not a generic admin table. On mobile, prioritize cover, title, host, date/time, safe location, and one obvious response action. Put advanced host controls behind progressive disclosure. Keep informative labels when using playful imagery or emoji.

The application shell should be restrained; event pages may be expressive. Use original artwork and licensed fonts. The design specification defines layout, spacing, tokens, breakpoints, micro-interactions, and required states. Choose distinct typography and a coherent theme system rather than copying Partiful's proprietary visual identity.

Every interactive screen needs loading, empty, validation, permission-denied, rate-limited, offline, partial-failure, and success states where applicable. Long operations show progress and can be retried safely. Forms retain user input after recoverable errors. Unavailable provider functionality is hidden or clearly disabled with an explanation, not represented by a clickable mock.

Keyboard focus, screen-reader labels, contrast, zoom, error association, motion preferences, and adequate touch targets are release requirements. Target WCAG 2.2 AA and validate with automated and manual methods; an automated score is not a conformance certification [S12].

## 8. Technical recommendation

| Area | Default |
|---|---|
| Language | Strict TypeScript throughout application and domain packages. |
| Web | Current supported stable Next.js App Router and React, pinned after P0 compatibility checks. |
| UI | Tailwind CSS with accessible Radix/shadcn-style primitives, original tokens, and self-hosted licensed fonts. |
| Persistence | PostgreSQL and Drizzle, reviewed SQL migrations, real transaction tests. |
| Authentication | Better Auth using a patched supported release; email OTP first; optional provider plugins only after verification. |
| Jobs | Dedicated Node worker with pg-boss backed by PostgreSQL. |
| Media | Private persistent filesystem adapter for one host; S3-compatible adapter for larger deployments. |
| Email | SMTP transport; Mailpit or equivalent local capture only in development. |
| Payments | Provider abstraction; Stripe sandbox/connected accounts where eligible; disabled by default. |
| Web updates | Authorized cursor polling initially; optional SSE optimization only after profiling and reconnect tests. |
| Native | Expo/React Native in P8 with shared schemas and API client, not shared server internals. |
| Testing | Vitest, real PostgreSQL integration tests, Playwright, accessibility checks, and k6 or equivalent load tests. |
| Packaging | pnpm workspace, Docker Compose, reverse proxy, web process, worker process, and database. |

This is a modular monolith, not a microservice fleet. PostgreSQL already serves persistence and durable jobs; pg-boss explicitly supports PostgreSQL-backed processing [S06]. The worker is a separate process because durable work must not depend on one browser request remaining alive.

Pin versions in the repository after checking compatibility and security advisories. Do not blindly select 'latest' in production, copy stale setup snippets, or embed specific version numbers in this document as if they will remain current. Next.js self-hosting guidance covers reverse proxies, caching, and multi-instance considerations; the baseline is intentionally one web instance [S04].

## 9. Nonfunctional requirements

### Reliability

A successful command response means the durable state transition is committed, not merely queued in memory. External side effects use an outbox and idempotent handlers. Retry behavior must be bounded and observable. Provider timeouts can create unknown outcomes; reconciliation is required instead of optimistic success claims.

### Security

Deny by default, check permission at every server entry point, validate request schemas, protect sessions and mutating requests, sanitize user content, scope provider secrets, and audit privileged actions. The permission matrix and attack cases are mandatory engineering inputs. These controls align with OWASP authorization guidance but do not substitute for a security review [S11].

### Performance

Use a declared reference environment of 4 vCPU, 8 GB RAM, SSD-backed PostgreSQL, and one web/worker pair for the initial benchmark. This is a test configuration, not a purchased server recommendation or verified minimum. Target p95 normal read latency below 400 ms and write latency below 750 ms at the stated moderate-load profile, excluding upstream delivery/payment latency. Publish the actual dataset, concurrency, results, and bottlenecks.

Target mobile LCP at or below 2.5 seconds, INP at or below 200 ms, and CLS at or below 0.1 on measured key journeys. Lab results and field telemetry are reported separately. Large media and effects must not compromise RSVP usability. Performance targets that fail must be fixed or honestly reported as release blockers, not erased from the specification.

### Privacy and portability

No mandatory commercial analytics, contact harvesting, public bucket, or proprietary cloud control plane. Users can export their own data. Private exports are authenticated, expire, and do not include other people's secrets. Self-hosting documentation explains provider costs and data-processing responsibilities. Retention defaults are operational choices and need an operator's jurisdiction-specific review.

### International readiness

Use Unicode, translatable strings, locale-aware formatting, IANA time zones, and currency exponents. English is the first complete UI locale. Include Bangladesh time-zone and phone-format test fixtures. Do not bake US address, phone, currency, or week-start assumptions into domain logic. Additional complete translations are a contributor path rather than fake partially translated buttons.

## 10. Open-source policy

Recommended application license: AGPL-3.0-only, subject to the owner's confirmation before public publication. Record the chosen license in an ADR, use its unmodified official text, and include third-party notices. The final license choice is an owner decision; this PRD does not provide a legal opinion or apply a license to code that has not yet been written.

Use an original product identity. Keep all implemented core features available to self-hosters. Hosted operations can be a future commercial service, but no secret hosted API should be required for normal operation. Maintain SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, issue templates, migration notes, an SBOM, and documented governance. Credentials, customer data, and private recordings must never enter the public repository.

Existing alternatives were examined at README/product-description level, including Convite, Cactoide, and Hi.Events. They demonstrate reusable patterns, but this research is not a maintenance or security audit. P0 includes a bounded fork-versus-build checkpoint. Default to a clean implementation with mature libraries unless an existing project's tested architecture and license genuinely reduce work. Do not import a repository merely because it has a similar screenshot [S13-S15].

## 11. Agent execution contract

Claude Code must read the short root `CLAUDE.md`, current progress, and the relevant feature/task specification. It should not reread every document on every turn. The root instructions remain concise and refer to deeper documents by task. Anthropic documents persistent project instructions, scoped investigation, verification, and independent review as supported workflows [S01-S03].

Work in vertical slices. Write or extend failing acceptance tests, implement the smallest complete change, run relevant tests, inspect the browser, review the diff, and update evidence. Commit logical units when authorized. A screenshot without real persistence is not a completed feature. A backend endpoint without a usable required interface is not a completed feature either.

Use subagents for bounded documentation checks, independent security/QA review, and genuinely independent files. Assign one owner to shared database schema and core contracts. Do not run many agents against the same files and treat conflict resolution as a substitute for coordination. More tokens are not evidence of progress.

After repeated failed attempts, stop the loop, summarize the root cause and evidence, and choose a smaller experiment. Persist a handoff before context exhaustion. Never weaken tests, suppress errors globally, disable authorization, or replace integrations with mocks to obtain a green status.

No changes to paid accounts, DNS, live infrastructure, public repositories, real messages, production data, or financial operations are authorized merely by this specification. Local source edits and isolated tests are the intended implementation scope until the owner explicitly expands it.

## 12. Release acceptance

A phase passes only when its feature requirements, regression tests, authorization cases, and visual review are complete. Evidence must state the actual command, exit status, environment, revision, and artifact paths. External blockers and skipped tests remain visible.

Web release requires tested fresh install, upgrade, backup/restore, provider-outage behavior, cancellation/refunds in sandbox, privacy regression, accessibility review, and documented performance results. Native release additionally requires real device validation and release builds. Public launch requires owner approval of branding, license, privacy/terms, provider configuration, moderation policy, and live-money readiness where relevant.

The completion report must separate **implemented and verified**, **implemented but unverified**, **blocked externally**, and **not implemented**. Only the first category counts as complete.

## 13. Document map

- `docs/FEATURES.md`: numbered requirements and acceptance conditions.
- `docs/FEATURE_COVERAGE.md`: mapping of the earlier inventory, intentional changes, and external limits.
- `docs/ARCHITECTURE.md`, `DATA_MODEL.md`, `STATE_MACHINES.md`: technical contracts.
- `docs/PERMISSIONS.md`, `SECURITY.md`: access rules and threat controls.
- `docs/DESIGN_SPEC.md`, `TEST_PLAN.md`: interface requirements and proof of correctness.
- `docs/ROADMAP.md`, `tasks/backlog.json`: execution order and machine-readable work.
- `docs/INTEGRATIONS.md`, `OPERATIONS.md`: provider and deployment responsibilities.
- `docs/DECISIONS.md`, `SOURCES.md`: assumptions, provisional choices, and references.
- `prompts/START.md`, `CONTINUE.md`, `REVIEW.md`: copy-ready Claude Code instructions.
