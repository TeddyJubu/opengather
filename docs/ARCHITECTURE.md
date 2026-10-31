# Architecture and implementation contracts

## 1. Shape of the system

A pnpm workspace contains one Next.js web application, one independently running Node worker, shared domain code, shared validation/contracts, and a later native client. PostgreSQL is the authoritative store. A reverse proxy terminates TLS. Private media is stored on a persistent volume for the single-host baseline or through an S3-compatible adapter.

The client sends a command to a route handler. The handler parses the request, derives the actor from server-controlled credentials, calls an authorization policy, and invokes a domain service. The domain service opens a short database transaction, locks any required inventory, changes state, appends audit/outbox records, and commits. External network work occurs after the transaction through a worker or a carefully reconciled synchronous adapter step.

Do not create a second independent backend service, Redis, Kafka, Elasticsearch, Kubernetes cluster, or generic plugin marketplace at baseline. Add infrastructure only to solve a measured problem and record an ADR.

## 2. Intended repository layout

```text
apps/
  web/                    Next.js routes, server adapters, page composition
  worker/                 durable job handlers and scheduler
  mobile/                 created in P8, not an empty placeholder in P0
packages/
  domain/                 policies, state transitions, application services
  db/                     Drizzle schema, repositories, reviewed SQL migrations
  contracts/              request/response schemas, safe DTOs, event schemas
  ui/                     web design primitives and tokens
  adapters/               email, storage, payment, push, optional messaging
  test-support/           fixtures, clocks, mail helpers, database isolation
  api-client/             typed HTTP client, added when useful
infra/                    Docker, proxy, operational scripts
scripts/                  setup, verification, backup/restore helpers
artifacts/                generated evidence, normally excluded from source git
spec/ or docs/            this specification and decisions
```

Preserve the supplied top-level documentation paths unless all references are deliberately migrated. Do not move files merely to make a preferred scaffold look tidy.

Import direction: clients -> contracts; server adapters -> domain -> repositories/ports; adapters implement domain ports. Domain services must not import React, Next.js request objects, Stripe checkout UI, or browser globals. Database access never reaches a client bundle. A route handler should not contain a second version of the RSVP algorithm.

## 3. Runtime decisions

Choose supported stable package versions in P0. Record Node, pnpm, Next.js, React, PostgreSQL, auth library, job queue, and native compatibility in `docs/VERSIONS.md` when implemented. The supplied package is not an application scaffold and intentionally has no invented lockfile.

Use Node runtime for handlers that touch PostgreSQL, filesystem, image libraries, or payment verification. Do not deploy them to an incompatible edge runtime. A static export cannot implement authenticated guest management or webhooks. The first production deployment has one web replica; multiple replicas require shared storage and cache invalidation verification, not a replica-count edit alone.

## 4. Authentication and scoped guests

Use the auth library for OTP creation/verification, account identity, session cookies, OAuth if enabled, and supported second factors. Validate current configuration and security fixes before integration.

The application's authorization model remains separate. A library may create an internal identity row for a verified guest; that does not automatically create a public social profile or grant global account capabilities. Represent guest-purpose sessions explicitly, with a single event scope and participant identity. A P0 spike must prove that the chosen library can enforce this through supported session metadata or a narrowly scoped capability exchange. Document the chosen mechanism and tests in an ADR before building invitation flows.

Never let a client-supplied `userId`, `guestId`, `role`, or `verifiedEmail` establish identity. An event-view token is not an authentication token. A guest-management capability is not a host token. Explicitly promoting an internal guest identity to an account creates profile/preferences, reconciles event records under a transaction, and preserves identity ownership proofs.

Persistent sessions use HttpOnly, Secure-in-production cookies and a suitable SameSite policy. Mutations require origin validation/CSRF protection. Native session credentials live in supported OS secure storage. Never put credentials in localStorage or a public URL after the initial one-time exchange.

## 5. Policy layer and safe projections

Define a typed `Actor` union and explicit actions such as `event.viewPreview`, `event.viewExactVenue`, `event.manage`, `guest.readContact`, `guest.export`, `admission.approve`, `ticket.checkIn`, `payment.refund`, and `community.moderate`.

Every repository query is scoped through a policy-authorized service. Prefer explicit field selection and separate DTOs:

- `PublicEventPreview`: title/cover/date/coarse area only if policy permits.
- `ParticipantEventView`: additional approved details according to current admission.
- `HostEventView`: operational controls and role-authorized guest fields.
- `CheckInTicketView`: attendee display name, tier, credential status, no email/answers.
- `BuyerReceiptView`: only that buyer's order and financial state.

Do not fetch a full row and send it to the browser with the expectation that a component will hide fields. SQL constraints support correctness, but application policies remain necessary. No direct public database API is required. RLS may be added as defense in depth only with a reviewed identity/connection strategy; do not assert 'RLS protects it' when all requests use a bypass role.

## 6. HTTP contract

Use versioned JSON endpoints under `/api/v1`. Standardize errors with `code`, safe `message`, optional `fieldErrors`, `requestId`, and optional `retryAfter`. Distinguish validation (422), unauthenticated (401), forbidden/not-disclosed resource (403/404 according to policy), conflict (409), and rate limit (429). Never leak stack traces or provider secrets.

Mutating commands that can be retried use an idempotency key scoped to actor, command, and resource. Store a canonical request hash and response reference. The same key with a different payload returns conflict. A completed command returns its previous result on retry. A pending or unknown external operation cannot be replayed as a new purchase.

Use opaque stable IDs, cursor pagination with a stable tie-breaker, configurable bounded page sizes, and allowlisted sort keys. Versioned update commands carry an expected revision; stale edits return a conflict and preserve the draft for reconciliation.

Representative routes to implement, not a claim that endpoints already exist:

| Route family | Commands and reads |
|---|---|
| `/events` | create, list own, retrieve permitted projection, update, publish, clone, cancel, archive |
| `/events/:id/invitations` | preview recipients, create batch, resend, revoke, status |
| `/events/:id/participations` | own RSVP, host filters, approval, removal, party-size change |
| `/events/:id/questions` | schema versions, own answers, authorized answer export |
| `/events/:id/poll` | options, own votes, authorized results, finalize |
| `/events/:id/messages` | comments, replies, reactions, announcements |
| `/events/:id/media` | upload intent, completion, permitted reads, removal, album export |
| `/events/:id/orders` | quote, checkout reservation, own receipt, organizer report |
| `/events/:id/check-in` | scan, lookup, undo; exact staff scope required |
| `/communities`, `/rooms`, `/conversations` | memberships, posts/messages, request/accept, moderation |
| `/cards`, `/plans`, `/series` | bounded content-specific lifecycle commands |
| `/me` | preferences, profile, sessions, blocks, exports, deletion |
| `/webhooks/:provider` | raw-body verified provider input; not cookie-authenticated |
| `/feeds/:token` | read-only private calendar projection with revocation |

Publish generated OpenAPI or equivalent documented schemas once implemented. API tokens in P6 use the same policy layer, never a shortcut around it.

## 7. Jobs, outbox, and side effects

Use pg-boss as the worker queue; keep business notification and outbox records independent of a queue row's retention. In the business transaction, write the state change and an `outbox_events` row. A dispatcher claims rows, enqueues work, and marks them dispatched. A crash between enqueue and marking can create duplicates, so handlers use stable event IDs and deduplication constraints.

Where the pinned pg-boss/Drizzle combination supports transaction-aware enqueue, it may replace the dispatcher after an ADR and rollback tests. Never assume two database clients share one transaction just because they point to the same database.

Default job families: invitation delivery, reminder schedule/reconcile, broadcast fanout, media processing, album export, waitlist promotion, checkout expiration/reconciliation, refund reconciliation, webhook processing, retention purge, and backup verification alerts.

Handlers check current resource status and permissions. Do not embed a stale full guest list in a job and trust it later. Record retry count, backoff, next attempt, terminal error, and a dead-letter action. Outbound email cannot be guaranteed exactly once when a transport accepts a message but loses the acknowledgment; record an ambiguous attempt and apply a provider-specific reconciliation/retry policy. Never advertise a distributed side effect as mathematically exactly-once.

## 8. Real-time behavior

Use authorized incremental polling initially, with bounded page size, an opaque cursor, backoff when hidden/offline, and a target of updates visible within five seconds for active conversations. This is an intentional simpler baseline.

Only introduce SSE when measured usage justifies it. SSE authorization is checked at connect, on scope changes, and before delivery. Send event IDs and refetch permitted DTOs rather than broadcasting full private records. Handle reconnect cursors, duplicates, missed events, proxy buffering, and backpressure. Do not use process memory as the durable message store.

## 9. Media and search

`StoragePort` supports write quarantine, read private object, remove all variants, and issue short-lived access where appropriate. Filesystem paths are server-generated and outside the public directory. An S3 backend uses private buckets. Browser-supplied object keys never establish ownership.

Process images with a maintained library. Enforce limits before decode and during processing. Video processing runs in a bounded worker with fixed command arguments and no user-controlled shell. Keep optional video disabled until the processing and abuse controls exist.

Use PostgreSQL search initially. Search queries filter permissions before returning snippets, ranks, counts, and facets. A separate search service is not needed until documented query plans demonstrate a problem.

## 10. Caching and PWA policy

Public immutable assets may be cached. Authenticated event HTML, React data payloads, feeds, guest lists, orders, private media, and messages must not be stored in a shared public cache. Service-worker caching is an allowlist for the application shell and approved static assets only. On logout, clear account-scoped client caches. Protect previews and test browser back navigation after revocation.

PWA installation is optional. It does not replace native contact access, platform notification requirements, or real device tests. No sensitive offline check-in cache is required in this program.

## 11. Testing boundaries

Unit tests cover pure policy and transition logic. Integration tests use real PostgreSQL, real migrations, an isolated mail sink, and controllable adapter fixtures. Browser tests exercise real persistence and worker behavior. Sandbox tests exercise real payment-provider test credentials when authorized. Mocks are allowed to test errors, not to claim a live integration works.

A critical transaction test starts independent database connections and synchronizes their requests at a barrier. A sequential loop that calls the RSVP service 100 times does not test contention.
