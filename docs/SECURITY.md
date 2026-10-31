# Security and abuse-prevention requirements

This is an engineering threat model, not a security certification or jurisdiction-specific legal opinion. Independent review is required before public use, especially before handling money or sensitive communities.

## Threats and required controls

| Threat | Controls and verification |
|---|---|
| Cross-event or cross-organization access | Deny-by-default domain authorization, scoped queries, composite relations, hostile ID substitution tests and safe response projections. |
| Private venue or guest-data leak | Protected DTOs, server-rendering review, no private shared caches, signed/private media, calendar and notification policy checks, marker-based leak tests. |
| Forged identity or token misuse | Maintained auth library, verified address ownership, single-purpose scoped tokens, short-lived role links, reauthentication for sensitive account/finance changes. |
| Stolen sessions | Secure HttpOnly cookies, session revocation, CSRF protections, supported native token storage, no auth tokens in localStorage or URLs except deliberate one-time flows. |
| OTP brute force and email bombing | Per-recipient, principal, event and network limits; bounded attempts/TTL/resend; no account enumeration; instance-wide delivery budget. |
| Overselling and repeated operations | Database transactions/constraints, consistent lock order, command idempotency and concurrent-connection tests. |
| Forged/duplicate payment events | Raw-body provider verification, account/mode binding, unique receipts, monotonic state and reconciliation. |
| XSS in descriptions/messages/themes | Safe rich-text schema or sanitized Markdown, URL protocol allowlist, no raw HTML execution, restrictive CSP and output encoding. |
| Malicious uploads | Byte-level type validation, size/pixel/frame limits, quarantine, safe decoder processing, metadata stripping, approved variants and storage isolation. |
| SSRF from link previews/imports | Prefer no server fetch initially; later use constrained fetcher with DNS/IP validation, redirect revalidation, egress restrictions, timeouts and response-size limits. |
| CSV/spreadsheet injection | Neutralize formula prefixes in exports; validate imports, preview, dedupe and reject malformed fields. |
| Harassment and social-graph leakage | Message requests, consent-aware mutuals, blocks, reports, rate limits, privacy-filtered shared events and restrained notifications. |
| Provider-cost abuse | Hard caps, verified sender setup, invitation quotas, queue pause, no auto-enabling paid integrations or automatic paid fallback. |
| Dependency compromise | Lockfiles, minimal packages, advisory review, dependency scans, provenance/license inventory and controlled update PRs. |
| Credential leakage | Server-only configuration, secret scanning, redacted logs, no real tokens in fixtures, private backup handling and rotation procedure. |

## Authentication specifics

Use the chosen library's supported flows. Do not implement custom JWT signing, OTP randomness, password hashing, or session cryptography. The P0 spike must prove the required verified-guest scope can be expressed without accidentally granting a full-account session broader rights.

An internal auth record is acceptable for a guest, but no public profile or social discoverability is created without consent. Verified email ownership does not prove a real-world identity. Optional phone verification similarly does not guarantee the person is trustworthy.

Email-change and phone-change flows require current-session authentication, confirmation of the new destination, notification of the old destination, and explicit handling of pending invitations. Account linking never merges accounts merely because an untrusted provider supplies the same email string.

Privileged owner/operator and live-payment actions require recent authentication and stronger authentication when configured. Log role grants and revocations. Do not store full ticket or invite bearer values in audit records.

## Initial abuse budgets

All values are proposed defaults for a small instance and must be configurable and tested. They are not provider limits or legal requirements.

- OTP: 60-second resend delay, at most 5 attempts per challenge, 10-minute lifetime, and conservative recipient/network rolling-window budgets.
- Invitations: new untrusted accounts have a low daily send allowance; operators can raise limits after verification. CSV import does not bypass these limits.
- Anonymous endpoints: rate limit by multiple signals; do not rely only on IP addresses, which can be shared.
- Uploads: initially 15MB per image, 40 megapixels maximum decoded size, bounded GIF frames; community video uses separate quotas and asynchronous processing.
- Messaging: limit new requests and bursts separately from established conversations. Blocking immediately stops new direct deliveries.

Avoid hard lockouts that let an attacker permanently deny service to a victim's email. Expensive operation budgets must be shared across app replicas, not only held in process memory. Basic deployment can use PostgreSQL-backed counters; introduce a separate store only when measured need justifies it.

## Content and media handling

Never trust a filename extension or client MIME type. Disallow user-provided SVG/HTML by default unless a separately reviewed sanitizer/rasterization path exists. Decode images with patched libraries in a resource-limited worker; handle decompression bombs. Strip EXIF GPS and other unnecessary metadata from shared variants. Originals are private and follow the same event permissions.

For ZIP downloads, generate server-chosen safe filenames, prevent path traversal, cap total size/count, authorize each object at request and generation time, and expire the export. A role removed during a long-running export must not still receive the private bundle.

Private storage must not be placed under a framework public folder. File URLs must not permit object enumeration or direct bucket reads. Cache private responses conservatively; never cache a user-specific permission decision as a global result.

## Social experiments

Romantic-interest matching is disabled by default, limited to explicitly consenting adult participants, and reviewed separately before enabling. Do not send unsolicited anonymous-romance messages to nonparticipants. No inference of age from photos. Do not reveal identity through unique shared-event hints, timing, changing counts, or error messages. Age attestation alone may be insufficient for a particular deployment; activation remains an owner policy/legal decision.

Block/report and account deletion must remove the feature's active matches and notifications as appropriate. Do not expose this data in routine analytics, public profiles, host exports, or operator dashboards without an approved support purpose.

## Release blockers

Any demonstrated unauthorized private-data read, account takeover path, unpaid ticket issuance, oversell, duplicate admission, unsafe live refund, publicly accessible private storage, production secret exposure, or unresolved critical exploitable dependency blocks release.

For lower-severity issues, record severity, affected version, exposure, compensating controls, owner acceptance, and remediation. Do not reduce scanner severity merely to obtain a green badge. Include SECURITY.md, a private reporting channel, supported-version policy, and a disclosure process in the final application repository.
