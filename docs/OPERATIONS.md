# Operations, self-hosting and recovery

This document defines what the implementation must provide. No deployment was performed while preparing this package.

## Supported starting topology

One Docker Compose deployment with a web service, dedicated worker, PostgreSQL, private persistent media volume and reverse proxy. Local development adds Mailpit. Keep the database, mail capture and administrative ports off the public network. Redis, Kubernetes and separate search clusters are not baseline requirements.

The production image runs as a nonroot user, uses a minimal supported runtime, has explicit health checks, graceful shutdown and bounded resources. Pin build inputs and publish image digests. Local builds must not embed real production secrets in client bundles or image layers.

A Node/Docker deployment is the intended starting point. Shared hosting that cannot run a persistent application, worker and PostgreSQL is not a supported shortcut. Serverless/edge-only ports require a separate architecture review, not a change of one deployment button.

## Configuration contract

Provide a commented `.env.example` without working credentials. Validate required values at startup. Suggested names include APP_URL, DATABASE_URL, AUTH_SECRET, STORAGE_DRIVER, STORAGE_ROOT, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM and LOG_LEVEL. Provider-specific secrets are optional until that capability is enabled.

Mark every value as server-only, safe-public, build-time or runtime. Use a secrets manager or mounted environment for sensitive production values. Never prefix a secret with a client-public environment convention. APP_URL and proxy trust configuration must not come from an arbitrary Host header.

Production requires HTTPS, secure cookies, an explicit trusted-origin allowlist, correct proxy headers, request body limits and rate limits. Self-hosting docs must cover TLS renewal, DNS, email sender setup, migrations, storage permissions and worker startup.

Authentication needs `PUBLIC_URL` (the origin browsers use) and `AUTH_SECRET` (at least 32 random characters; it also encrypts stored sign-in codes, so rotating it invalidates codes in flight and signs everyone out). Local modes fall back to a fixed development value; production refuses to start without both. Production also requires an `https` `PUBLIC_URL` (plain http is accepted only for a loopback origin). Abuse budgets are `AUTH_CODE_TTL_SECONDS`, `AUTH_CODE_ATTEMPTS`, `AUTH_RESEND_DELAY_SECONDS`, `AUTH_CODES_PER_RECIPIENT_PER_HOUR` (per address and client network), `AUTH_CODES_PER_ADDRESS_PER_HOUR` (all networks), `AUTH_CODES_PER_INSTANCE_PER_HOUR` and `AUTH_REQUESTS_PER_IP_PER_MINUTE` (defaults 600, 5, 60, 5, 20, 1000, 10). The client network comes from `X-Forwarded-For`. With one reverse proxy that overwrites the header, a single value is used as is. When the proxy appends instead, list its addresses or CIDR ranges in `AUTH_TRUSTED_PROXIES`; the nearest untrusted hop is then the client, and a forwarded chain is otherwise ignored. A malformed entry stops startup. Without a resolvable address every client shares one budget, so set this before going live. Code-request records (`auth_code_requests`) store only a keyed hash of the address. Better Auth itself stores the raw client address and user agent on each session (`auth_sessions`) and the address in its rate-limit keys (`auth_rate_limits`, short-lived); treat both as personal data for retention and export. Guest sessions (one invitation, no account) end `AUTH_GUEST_SESSION_TTL_SECONDS` after they begin (default 86400, one day), however active they are.

Media: `STORAGE_ROOT` is the private directory for uploaded photos (avatars, ADR-028). It must be an absolute path, outside any web-served directory, on a persistent volume mounted at the same path in the web and worker containers, writable only by the app user; files are created 0600. Production refuses to start without it; local modes default to a directory under the system temp folder. Back it up with the database (see Backups). The worker decodes images with sharp 0.35.5, which loads a prebuilt libvips 8.18.7 bundled with about 25 third-party libraries (`@img/sharp-libvips-<platform>` 1.3.4). Any distributed image must include: the full LGPL-3.0 text (libvips itself, and libheif, librsvg, glib, cairo and the others marked LGPL); the licensing table from that package's `README.md` together with the licence text of each library it lists (for example aom's BSD-2-Clause and its Alliance for Open Media patent licence); and a written offer or link to the corresponding sources (libvips v8.18.7 at https://github.com/libvips/libvips and the bundle's build scripts at https://github.com/lovell/sharp-libvips for the 1.3.4 release). Keep the `.so`/`.dylib` files as separate, replaceable shared libraries (do not link them statically), so users keep their right to relink. Regenerate the list with `pnpm licenses list --prod` before each release (docs/VERSIONS.md).

## Install and upgrade

The final application README must demonstrate a clean installation on supported Linux and a contributor setup on supported desktop Docker environments. Record actual tested OS/runtime/database versions. No undocumented manual database edits or hidden cloud dashboard dependencies.

Run migrations as an explicit one-shot operation with a lock, not competing opportunistic startup hooks in every replica. Back up before significant changes. Use expand/contract changes when old workers or clients may still be running. Test upgrades from the last supported release using representative data and pending jobs.

A rollback plan states whether code rollback is safe with the new schema. Irreversible data transformations require a forward repair or tested restore plan. Do not pretend every migration has a safe automatic down migration.

## Health and observability

Expose minimal liveness and readiness endpoints without secrets. Readiness should check the dependencies needed for the service's role. A failed email provider should be visible without unnecessarily taking down read-only invitations.

Structured logs include request/command/job correlation IDs, sanitized actor/resource identifiers, outcome and duration. Exclude OTPs, bearer tokens, exact private venues, questionnaire answers, message bodies and payment credentials by default.

Track database pool saturation, slow queries, outbox age, oldest queued job, delivery failures/unknown outcomes, media quarantine backlog, reservation reconciliation lag, pending refunds, check-in conflicts, storage use, backup age and external spend. Alert thresholds are tuned from measured workload; include alert-routing tests.

Provide operator pause controls for outgoing email/SMS/push, new checkout, media processing and optional experiments. Pausing delivery must not erase queued intent. A cancellation message should not be lost because another bulk send is failing.

## Backups and restore

Back up PostgreSQL, private media and required configuration/keys separately but coherently. Encrypt off-machine backups, control access, and test key recovery. Do not include real backup credentials in a repository.

Initial small-instance objectives are a maximum 24-hour recovery point and a four-hour recovery time, subject to measured rehearsal and owner needs. Higher-volume ticketing deployments may need continuous database recovery and tighter objectives; do not advertise the initial values as guaranteed uptime.

A restore rehearsal uses an isolated environment with outbound delivery and live payments disabled. Restore database and media, apply the deletion/revocation ledger that postdates the snapshot, verify object references/counters, inspect pending jobs and reconcile provider state before reopening traffic. Avoid resending old invitations or reissuing tickets merely because a restored job appears unfinished.

Store deletion/revocation evidence in a way that survives restoring an earlier application backup. Backups containing erased data must expire under the stated retention policy. Restoring a backup is not permission to republish deleted personal data.

## Retention defaults for implementation review

Offer operator-configurable retention with safe documented defaults: short-lived OTP challenges; short-lived media export bundles (initially 24 hours); expired unclaimed invitations purged after a grace period (initially 30 days); redacted operational logs (initially 30 days); deleted-media purge within 30 days except documented holds. Avoid keeping unused uploaded files indefinitely.

Financial/audit records may have different retention obligations. Do not hard-code a claim of universal legal compliance. Minimize retained identifying fields and disclose what remains, why and for how long. Event cancellation does not erase payment history. Account deletion must explain delayed deletion and irreversible effects.

## Incident procedures

Write runbooks for private-data exposure, leaked key, payment mismatch, queue backlog, database outage, corrupted media, lost backup, abusive event, and failed upgrade. Each runbook identifies detection, containment, owner notification, recovery and follow-up evidence.

On a payment-state contradiction, halt affected issuance and reconcile; do not repair by manually inserting paid tickets. On a privacy incident, revoke affected access and purge managed caches while preserving appropriate incident evidence; do not claim already downloaded data can be recalled.

## Release artifacts

Release source, changelog, signed or integrity-verifiable build artifacts where supported, container digest, SBOM, license/asset notices, migration notes, tested environment matrix and known limitations. Pin CI actions and limit CI permissions. Protect release secrets from untrusted pull requests.

Public repository publication and production rollout are separate approved actions. A working local Docker stack is not evidence of a successful public deployment.
