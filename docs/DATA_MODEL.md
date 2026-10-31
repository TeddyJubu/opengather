# Data model and invariants

This is a conceptual schema contract, not executable migrations. Implement only the current phase's tables and add reviewed migrations incrementally. Avoid creating every future table in P0.

## Shared conventions

Use UUID primary keys, UTC `timestamptz` audit fields, explicit foreign keys, and integer revisions for mutable aggregates. Store an event's IANA time zone and relevant local wall-clock values in addition to UTC instants. Money uses bigint/integer minor units plus ISO currency and exponent. Validate JSON with versioned schemas; do not use JSON blobs to replace searchable, constrained core relationships.

Every child record must belong to the correct event, organization space, or conversation through enforceable references. Use composite foreign keys where necessary to prevent attaching one event's ticket tier, participant, media, or order item to another event. Index foreign keys used for joins or deletion. Use partial unique indexes for active credentials and event/user participation where appropriate.

Normalize email conservatively; document the auth library's policy, lowercase domains, and do not strip dots or plus tags as though all providers behave alike. Phone numbers use an international normalized form when enabled. Verification state and consent provenance are distinct fields.

## Identity and ownership

| Entity | Important fields and rules |
|---|---|
| Auth-library tables | Internal identities, verified identifiers, sessions, credentials, and verification records. Prefer upstream schema and migrations; document extensions. |
| `profiles` | `user_id`, display name, bio, avatar asset, birthday month/day, onboarding state, social opt-in, visibility configuration, locale, time zone. A verified guest need not have a public profile. |
| `spaces` | `id`, `kind=personal|organization`, name, slug, owner user. One personal space per member. Establish this ownership abstraction before organization UI. |
| `space_memberships` | Unique `(space_id,user_id)`; role and capability overrides; accepted/revoked timestamps. At least one active owner for an active organization. |
| `event_roles` | Unique event/user grant with capability set, grantor, expiry, and revocation. Event roles do not mutate organization membership. |
| `guest_principals` | Event-scoped verified identifier reference, display name, optional linked internal auth identity, verification level. No cross-event public discovery by default. |
| `access_grants` | Hashed random token, purpose, subject, event/resource scope, expiry, use constraints, revocation, version. Never store usable plaintext tokens. |
| `blocks` / `suppressions` | Block relationships distinct from host/category/channel unsubscribe; unique scope keys and provenance. |

An internal auth user identifier does not itself imply an unrestricted member session. Enforce the scope established in the authentication ADR. Guest-to-member promotion is a transaction that resolves duplicate participations and preserves the stronger evidence rather than granting access based on matching names.

## Events and attendance

| Entity | Important fields and rules |
|---|---|
| `events` | Space owner, title, description document, lifecycle, visibility, admission mode, start/end instants, zone, TBD flags, RSVP open/deadline, revision, schedule version, design configuration. |
| `event_locations` | Coarse area in a public-safe column set; exact venue, meeting URL, access instructions, and disclosure policy in a protected projection. |
| `event_capacity` | One row/event; total nullable, confirmed seats >= 0, held seats >= 0; if finite, confirmed + held <= total. All admission writers lock this row. |
| `invitations` | Event, intended verified identifier or open grant, inviter, state, sent/accepted/revoked timestamps. Delivery attempts are separate. |
| `participations` | Event, user or scoped guest principal, intent, moderation state, allocation state, party size, eligible queue timestamp, revision. A check enforces exactly one principal reference. |
| `attendees` | Named or unnamed seats attached to a participation; stable individual IDs for free-event partial check-in. Avoid forcing unnecessary personal data for companions. |
| `waitlist_entries` | Participation, eligible sequence, queue state, offer reference, expiry. One active waitlist entry per participation. |
| `check_ins` | Event, attendee or ticket, actor, checked-in timestamp, optional reversal. Enforce one current admission per subject. Immutable history lives separately. |
| `questions` / `question_versions` | Stable question ID, answer type, versioned label/options, required flag, active state, order. |
| `answers` | Participation, question/version, validated value, updated timestamp. Never include in guest-facing DTOs. |
| `schedule_polls` / `poll_options` / `poll_votes` | Event and zone, option instants, unique option/participant vote, finalization revision; final choice must belong to the poll. |
| `event_series` / `series_occurrences` | Zone, validated restricted recurrence rule, local schedule, generation horizon, unique series/occurrence key, event reference. |

For the baseline, capacity counters are authoritative transactional aggregates and are checked against allocations by a reconciliation job. Every counter mutation happens with the relevant participation/order in the same transaction. A counter mismatch raises an alert and blocks unsafe admission; a background job must not silently discard a confirmed attendee to repair it.

Materialized counts for dashboards and profiles are nonauthoritative and permission-filtered. Never use an eventually consistent guest-count cache to decide whether a seat can be sold.

## Media and communication

| Entity | Important fields and rules |
|---|---|
| `media_assets` | Owner, resource scope, quarantine/processing/ready/rejected/deleted state, content signature, bytes, dimensions, variant references, retention metadata. |
| `media_variants` | Asset, variant type, backend/object key, checksum, size, expiry. Source and variants inherit authorization. |
| `export_jobs` | Requestor, scope, requested fields, status, asset reference, expiry; permission rechecked at delivery. |
| `event_posts` | Event, author principal, parent post, sanitized content, moderation/deletion state, revision. |
| `reactions` | Actor, target, approved reaction type; unique actor/target/reaction. |
| `announcements` | Event, author, content, recipient selector, scheduled time, schedule version, publication status. |
| `notifications` | Logical recipient, category, scope, deduplication key, unread/read timestamps. |
| `delivery_attempts` | Logical notification, channel/provider, provider message ID, attempt number, status including unknown, safe error code, timestamps. |
| `outbox_events` | Stable event ID, type/version, aggregate reference, minimal payload, created/dispatched timestamps. |

Do not duplicate raw message text, exact venues, or recipient email lists in audit records or queue metadata where a stable reference is sufficient.

## Communities, discovery, and social features

`communities` belong to an owner space and specify public/private discovery plus membership policy. `community_memberships` have owner/admin/moderator/member roles independent of event roles. `community_events` reference events but do not grant their permissions. `rooms`, `room_memberships`, and `room_messages` implement conversations with per-room rules and read cursors.

`conversations` have explicit participants and request/accepted/blocked/closed state. A message sender must be an active participant. `messages` and `message_reports` keep content and report evidence separate. `follows` and `event_interests` record affirmative user actions. Shared-event connections are derived through permission-filtered queries or revocable derived records, not a permanent public list copied at the time of RSVP.

Discovery can use generated PostgreSQL search vectors on public-safe fields. Filtering for lifecycle, public visibility, moderation, and dates is required before facets or ranking. Optional mutual-interest records are a separate, restricted table with short retention, reciprocal matching, and no sender-count public API.

## Commerce

| Entity | Important fields and rules |
|---|---|
| `payment_accounts` | Space, provider, mode, external account reference, capability state. Secrets belong in deployment configuration or encrypted secret storage, not ordinary response DTOs. |
| `ticket_types` | Event, title/description, currency, amount, inventory limit, sold/held counters, sale window, hidden flag, max/order. |
| `price_quotes` | Buyer, event, immutable line details, tax/fee treatment, discount allocation, total, currency/exponent, expiry, version. |
| `orders` | Event, buyer, quote, lifecycle, provider reference, idempotency reference, reconciliation state. Keep paid amount and refunded amount separate. |
| `order_items` | Ticket tier snapshot, quantity or individual seat item, immutable price allocation, tax/fee amounts, refund eligibility. |
| `reservations` | Order/offer, event seats, tier seats, state, expires_at, provider-confirmed release time; one release transition per reservation. |
| `payments` | Provider account/mode, external payment ID, amount/currency, canonical status, provider update reference. Unique external payment within account/mode. |
| `payment_events` | Provider event ID, account/mode, payload checksum, signature acceptance, received/processed timestamps. Unique delivery identity. |
| `tickets` | Order item and attendee reference, credential hash, active/revoked/refunded state, issuance time. Unique one-ticket-per-seat issuance key. |
| `discounts` / `redemptions` | Code hash/normalized value, eligible tiers, rule type/value, cap, held/used counts, reservation linkage, release state. |
| `refunds` | Selected items, amount, reason, idempotency key, provider reference, requested/pending/succeeded/failed state. |
| `financial_entries` | Append-only evidence of charge, refund, dispute, and provider-reported fee/payout events; corrections append rather than rewrite history. |

The reporting ledger is not advertised as a complete accounting system. Reconcile to the payment provider and export appropriately scoped records. No application balance implies the operator can pay out arbitrary third-party money.

## Cards and lightweight plans

`cards` hold owner, content, design, publication state, revision, and access policy. `card_contributions` hold contributor, content, visibility and moderation state. Separate view and contribution grants. `plans`, `plan_memberships`, and `plan_changes` provide accountable shared editing and reminders. `recap_snapshots` are user-scoped, generated from allowed data, and optionally exported after preview.

## System records

Use `audit_events`, `reports`, `moderation_actions`, `idempotency_records`, `retention_requests`, and a limited `instance_settings` table. Keep secrets out of settings returned to browsers. Auth, business API, worker, migration, and backup roles receive the minimum database privileges they need; runtime roles must not own the schema or have superuser privileges.

## Index and query requirements

Index event/time/status queries, invitation recipient/event lookup, participation event/intent/moderation, ordered active waitlists, message conversation/time/id, ready notification due times, and payment unresolved state. Cursor pagination includes a deterministic ID tie-breaker. Run EXPLAIN on realistic seeded data before adding speculative composite indexes. Bound connection pools for web and workers together and reserve administrative capacity.

## Nonnegotiable invariants

1. One active participation per event and verified principal; identity merging cannot create extra seats.
2. Event and tier limits account for confirmed inventory plus holds atomically.
3. Guest-list and exact-venue projections never expose fields forbidden by current policy.
4. A payment success event can issue each ticket at most once.
5. A ticket can have at most one unreversed check-in.
6. Refunded/revoked tickets cannot gain admission from an old QR code.
7. Idempotency keys are bound to their actor, resource, command, and request hash.
8. A deleted/revoked record cannot remain accessible through an old export or feed beyond an explicitly bounded signed-URL window.
9. A community or organization role cannot leak into a different scope.
10. Counter repair and financial reconciliation never silently invent successful external actions.
