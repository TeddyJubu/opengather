# Baseline threat model

FND-006. Written 2026-10-31, before any of the workflows below exist, so their safeguards are designed in rather than retrofitted. [SECURITY.md](SECURITY.md) holds the threat catalogue and abuse budgets; this document applies it to each sensitive area and names the features and tests that must carry each control. It is an engineering model, not a security certification.

`tests/threat-model.unit.test.ts` checks the structure of this file. Every area keeps the same fields; every feature and test ID it names must exist. If any owning feature is no longer `planned`, that area's **Status** must stop saying `planned` and describe what is actually implemented.

## Trust boundaries

1. **Browser ↔ web app.** All client input is untrusted: identifiers, roles, emails, prices, file types. The actor is derived only from server-held session state (ARCHITECTURE §4).
2. **Web app / worker ↔ PostgreSQL.** The database is trusted storage but not an authorization layer. Every query runs through a domain service that has already applied policy.
3. **Worker ↔ external providers.** SMTP, payment provider, storage and push. Their responses can be late, duplicated, forged (webhooks) or lost; side effects are at-least-once.
4. **Email inbox ↔ web app.** Links in mail are opened by scanners, forwarded to other people and left in shared inboxes.
5. **Operator ↔ instance.** Self-hosters hold database and secret access; the product must not assume a trusted network or a careful operator.

## Implemented surfaces (as of P0-T01)

| Surface | Exposure | Controls in place | Verified by |
|---|---|---|---|
| `GET /api/v1/health` | Public | Returns only `ok` or `degraded`, never cached (`no-store`) | `e2e/system.e2e.ts`, `e2e/production.e2e.ts` |
| `/system` and the diagnostic-email action | Development and test only | Domain policy denies in production. A layout gate returns 404 before streaming. The recipient is fixed in config, never user input. A production build refuses development mode; it accepts test mode only with `COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD=1`, an escape hatch set only by the e2e suite. Operators must never set it (OPERATIONS documentation will repeat this). | `packages/domain/src/policy.unit.test.ts`, `tests/system.int.test.ts`, `e2e/production.e2e.ts` |
| Worker heartbeat | Internal | Only the system worker actor may write it | `tests/system.int.test.ts` |

## 1. Guest links

**Assets:** event-view links, invitation tokens, guest-management capabilities, QR codes, RSVP state.

**Entry points:** shared URLs and QR scans; email invitation links (opened by scanners and forwarded); reinvitation sends.

**Threats:**
- A forwarded link is treated as proof of identity, and someone else answers or edits the invitee's RSVP.
- An email security scanner's GET request consumes a one-time link or records an RSVP.
- Tokens are enumerated or guessed, or leak through Referer headers, logs, analytics or browser history.
- A view token is replayed as a management capability, role grant, ticket or session (token confusion).
- A link is still usable after the guest is removed or the event becomes private.

**Required controls:**
- Single-purpose tokens bound to purpose, event, subject and expiry, with at least 128 bits of randomness from the platform CSPRNG. Only a hash is stored. Tokens are revocable.
- GET never changes state. Consuming a token or changing an RSVP requires a POST with origin/CSRF checks and an explicit user action.
- Invitation links identify a recipient but do not authenticate them. Verified email (AUTH-002) is required before acting as that guest.
- `Referrer-Policy: no-referrer` on token pages. Tokens are redacted from logs and errors. After exchange, the URL drops the token and redirects to a cookie-backed scoped session.
- Removal and privacy changes revoke tokens immediately (PRV-008). Every request rechecks the current grant.

**Owning features:** INV-001, INV-003, INV-005, INV-006, INV-008, AUTH-002, PRV-006, PRV-008, AUTH-009

**Verification:** SEC-03, SEC-04, SEC-06

**Status:** in progress. AUTH-002 (P1-T01, ADR-027): an invitation link names the event but authenticates nobody; a verified email code plus a server-side invitation lookup grants a session scoped to that one event, and every RSVP rechecks the invitation (`tests/guest-auth-scope.int.test.ts`, `tests/guest-rsvp.int.test.ts`). No invitation tokens exist yet; INV-001 adds them on this mechanism.

## 2. Authentication

**Assets:** account sessions, event-scoped guest sessions, OTP challenges, contact-address ownership, role grants.

**Entry points:** OTP request and verify; session cookies; account claim and merge; contact-identity changes; native sign-in (P8).

**Threats:**
- OTP brute force, and email bombing that turns OTP requests into a spam relay or a cost attack.
- Account enumeration through different responses, timing or rate-limit messages.
- An event-scoped guest session gains full-account or other-event capabilities.
- Session theft (XSS, insecure cookie flags), CSRF on mutations, or no server-side revocation.
- Account takeover through email change, or through merging accounts on an unverified provider email.

**Required controls:**
- Better Auth's supported OTP flow only; no custom cryptography. OTPs get a 10-minute lifetime, at most 5 attempts per challenge and a 60-second resend delay. Budgets apply per recipient, principal and network, enforced in PostgreSQL so they hold across replicas.
- Identical responses and comparable timing whether or not an account exists.
- Guest sessions carry explicit purpose and event scope, and policy checks that scope on every action (ARCHITECTURE §4).
- HttpOnly, Secure, SameSite cookies; origin/CSRF validation on every mutation; server-side session revocation (AUTH-004); no tokens in localStorage.
- Email change requires the current session, confirmation from the new address and notice to the old one. Accounts are never merged on an unverified email string. Privileged actions require recent or stronger authentication (AUX-004).

**Owning features:** AUTH-001, AUTH-002, AUTH-003, AUTH-004, AUTH-009, AUX-002, AUX-004, ADM-004, NAT-002

**Verification:** SEC-04, SEC-06

**Status:** in progress. AUTH-001..003 (P1-T01, ADR-027): Better Auth email codes with PostgreSQL-backed per-address and per-network budgets, identical answers for known and unknown addresses, guest sessions limited to one event, deny-by-default endpoint allowlist, and an explicit account claim without merging (`tests/auth-code.int.test.ts`, `tests/guest-auth-scope.int.test.ts`, `tests/account-claim.int.test.ts`). AUTH-004 (P1-T02, ADR-029): sign out of one session or everywhere, enforced by deleting the session row so every entry point refuses it on the next request; an absolute guest-session lifetime (one day by default, `AUTH_GUEST_SESSION_TTL_SECONDS`) enforced by our own code, including on HTTP get-session; `no-store` on auth answers and `Clear-Site-Data` on sign-out (`tests/sessions.int.test.ts`, `e2e/settings.e2e.ts`). Email change and recent-authentication rules remain planned.

## 3. Private venues

**Assets:** exact address and meeting credentials, coarse public area, guest list, event time and attendance.

**Entry points:** event HTML and RSC payloads, the API, Open Graph previews, calendar exports and feeds, notifications, search indexes, exports, logs, caches.

**Threats:**
- The exact venue reaches a pending, waitlisted, declined or removed guest, or an anonymous viewer.
- Leaks through a side surface: OG tags, an ICS feed, an email preview, a search snippet, a cached response, image EXIF data, or an RSC payload carrying fields that the UI hides.
- Removal is not enforced for open tabs, calendar subscriptions or queued notifications.

**Required controls:**
- The exact venue is stored apart from the coarse area, and only confirmed admission reveals it. Typed projections (`PublicEventPreview`, `ParticipantEventView`) use explicit field selection; whole rows are never sent to components.
- One policy covers every surface, including feeds, OG, notifications and exports. Policy is rechecked when a job executes. Authenticated responses are never stored in a shared cache.
- Marker-based leak tests search every unauthorized surface for fake venue strings (SEC-02).
- Calendar feed tokens are revocable, and feeds re-project on every fetch (CAL-002, CAL-003).

**Owning features:** EVT-004, EVT-008, PRV-002, PRV-003, PRV-005, PRV-008, CAL-002, CAL-003, EXP-002

**Verification:** SEC-01, SEC-02, SEC-03

**Status:** in progress (EVT-004 and EVT-008 not yet accepted). The hosting MVP (ADR-031) stores the coarse public area on the event and the exact address or meeting link in a separate `event_venues` row, read only for the host and for a guest whose place is confirmed; anyone without a confirmed place gets the event without it (the server never loads it for them) (`tests/hosting.int.test.ts`, `e2e/hosting.e2e.ts`). Disclosure settings, online meeting credentials, calendars, share previews and exports remain planned.

## 4. Contact imports

**Assets:** imported names, emails and phone numbers of people who never signed up; saved guest groups; native address-book access.

**Entry points:** CSV bulk import, past-event reinvitation, saved groups, native selective contacts (P8), portability import.

**Threats:**
- Hosts upload large scraped lists, turning the instance into a spam source and damaging sender reputation.
- Imported contacts become discoverable or exposed to other hosts and guests.
- CSV or formula injection in later exports; malformed or oversized files exhaust the parser.
- Native code bulk-uploads the whole address book instead of only the contacts the user chose.
- A URL-based import (portability, calendar or list import) makes the server fetch internal addresses (SSRF).

**Required controls:**
- Imports go through the same invitation quotas; new accounts get a low daily allowance (SECURITY abuse budgets). Imports are preview, dedupe and confirm, never auto-send.
- Imported records belong to the host's event or group only. They are never added to a global directory or used for "people you may know".
- Validate rows and bound file size and row count. Neutralize formula prefixes on export (SEC-05).
- Native access uses the platform's selective contact picker; only chosen entries leave the device (NAT-005).
- Prefer file uploads to server-side fetches. Any URL fetcher validates DNS and IP ranges, rechecks every redirect, restricts egress and bounds time and response size (SECURITY: SSRF).

**Owning features:** INV-004, INV-008, AUX-006, INT-004, NAT-005, SOC-004

**Verification:** SEC-05, SEC-06

**Status:** planned. No import path exists yet.

## 5. Media

**Assets:** private album originals and variants, EXIF location data, storage capacity.

**Entry points:** upload intent and completion, album reads, single and ZIP downloads, theme import, community media, native sharing.

**Threats:**
- Malicious files: decompression bombs, polyglots, SVG/HTML script execution, oversized GIF frames.
- EXIF GPS data in shared variants reveals a home address.
- Direct object URLs allow enumeration or bypass of event permissions; a removed guest still finishes a long ZIP export.
- Path traversal in archive names; storage exhaustion.

**Required controls:**
- Byte-level type detection; reject SVG/HTML. Limits of 15 MB, 40 megapixels and bounded frames apply before decoding. Upload goes through quarantine, then decoding in a resource-limited worker with a patched library (MED-002, MED-009).
- Strip metadata from every shared variant; originals stay private.
- Private storage outside any public folder. Short-lived authorized access, checked per object at request time and again at export-generation time. Server-chosen archive filenames.
- Per-event and per-instance quotas (MED-010).

**Owning features:** MED-001, MED-002, MED-005, MED-006, MED-007, MED-009, MED-010, DSN-007, COM-009, NAT-007

**Verification:** SEC-03, SEC-05

**Status:** planned (MED-*). AUTH-005 avatars (P1-T02, ADR-028) added a private filesystem storage adapter and a worker-side libvips decoder with byte-signature checks, size and pixel limits, quarantine and metadata stripping (`tests/avatar.int.test.ts`); the shared media pipeline, variants, albums and event media remain planned.

## 6. Messages

**Assets:** comments, announcements, direct messages, community posts, notification content.

**Entry points:** event comments and replies, scheduled announcements, DM requests, community posts, email and push notifications, realtime polling.

**Threats:**
- Stored XSS through rich text, links or themes.
- Harassment: unsolicited DMs, evading blocks, notification floods.
- A removed or blocked member keeps receiving messages through queued jobs or a polling cursor.
- Notification bodies leak private event details to lock screens or the wrong recipient.
- Link previews make the server fetch attacker-chosen URLs (SSRF), or announcement fan-out runs up paid email and SMS costs.

**Required controls:**
- A safe rich-text schema with a URL protocol allowlist and no raw HTML execution, plus a restrictive CSP.
- Message requests for new contacts. Blocks stop new deliveries immediately (AUTH-007, SOC-007). Separate burst limits for new and established conversations.
- Polling and delivery recheck authorization on every cursor fetch and when a job executes; full private records are never broadcast.
- Notifications contain the minimum content, and the channel is decided when the send executes.
- No server-side link previews at first; any later fetcher uses the constrained SSRF controls. Fan-out is held to hard instance delivery budgets with a queue pause, and paid channels never switch on automatically.

**Owning features:** MSG-002, MSG-005, MSG-007, SOC-005, SOC-006, SOC-007, COM-005, AUTH-007, ADM-002, ADM-003

**Verification:** SEC-01, SEC-03, SEC-05

**Status:** in progress. AUTH-007 (P1-T03, ADR-030): blocks are stored per address with one symmetric `mayContact` check; the event-email worker calls it when each send executes (ADR-031), so a blocked address stops receiving host invitation and cancellation emails, queued ones included (`tests/account-data.int.test.ts`, `tests/hosting.int.test.ts`). Event descriptions render as React elements with an http(s)-only link allowlist and no HTML (`apps/web/src/ui/rich-text.unit.test.ts`). Comments, announcements, direct messages, message requests, burst limits and link previews remain planned (MSG-*, SOC-*).

## 7. Money

**Assets:** orders, quotes, payment and refund state, organizer payouts, discount codes, ticket inventory.

**Entry points:** checkout creation, provider webhooks, the success redirect, refund requests, event cancellation, organizer reports.

**Threats:**
- Treating the success redirect as proof of payment, so tickets are issued unpaid.
- Webhook forgery, replay or out-of-order delivery; events from another connected account or mode.
- Overselling seats or capped discount codes under concurrency; duplicate checkout sessions after a lost response.
- Refund double-processing; a refund state that can regress; floating-point money.

**Required controls:**
- Payment is verified with the provider. Webhook bodies are verified on the raw request and bound to account and mode. Issuance is idempotent under unique constraints (PAY-01, PAY-02, PAY-03).
- Immutable server-side quotes. Inventory is reserved in a database transaction before checkout opens, with a consistent lock order (PAY-04). Provider calls use stable idempotency keys (PAY-05).
- Monotonic financial states: requested, pending, refunded and failed are distinct (PAY-07, PAY-09). Amounts are integer minor units plus a currency exponent.
- Payments are disabled by default. Only sandbox credentials are used until the owner approves live money.

**Owning features:** PAY-001, PAY-002, PAY-009, PAY-010, PAY-011, TKT-001, TKT-004, TKT-006, TKT-007, TKT-008, TKT-009, TKT-019

**Verification:** PAY-01, PAY-02, PAY-03, PAY-04, PAY-05, PAY-06, PAY-07, PAY-08, PAY-09

**Status:** planned. No payment adapter exists yet; live payments are not authorized.

## 8. Staff privileges

**Assets:** cohost, administrator and door-staff grants; check-in credentials; guest exports; moderation powers; the operator console.

**Entry points:** cohost invitations, organization and community role management, staff-only grants, scanner sessions, manual lookup, exports, the moderation console.

**Threats:**
- Door staff use their grant to read contact details, answers or exports, or to manage the event.
- A revoked staff member keeps working in an open scanner session.
- Privilege escalation: a cohost removes the owner, or role-grant links are reused.
- Concurrent duplicate admission, or a check-in that can't be audited.
- Exports carry more fields than the role allows, or CSV injection.

**Required controls:**
- Capability-scoped actions (`ticket.checkIn` and nothing else for door staff). The `CheckInTicketView` projection has no email or answers (TKT-016).
- Every scan and lookup rechecks the grant, so revocation takes effect immediately (TKT-02).
- Ownership changes require the owner and recent authentication. Role grants are logged without storing bearer values; role links are single-purpose and short-lived.
- Atomic check-in under a uniqueness constraint, with audited undo (TKT-014, TKT-017; TKT-01, TKT-03).
- Field-level export authorization and formula neutralization (RSV-016).

**Owning features:** EVT-011, ORG-006, COM-003, TKT-014, TKT-015, TKT-016, TKT-017, RSV-016, RSV-017, ADM-003, AUX-004

**Verification:** SEC-01, TKT-01, TKT-02, TKT-03

**Status:** planned. No roles exist yet.
