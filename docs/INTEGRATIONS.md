# Provider adapters and capability boundaries

Core self-hosted use requires PostgreSQL, the application/worker, private storage and a usable email transport. A local demonstration uses Mailpit instead of delivering to real recipients. Paid provider accounts are not required to develop the product.

## Capability matrix

| Area | Baseline | Optional live adapter | Missing-provider behavior |
|---|---|---|---|
| Authentication | Email code through maintained auth library; Mailpit in dev | Verified phone, configured OAuth, supported passkeys/MFA | Hide unsupported sign-in options; do not fabricate OTP delivery. |
| Email | SMTP interface, local capture | Operator-selected transactional SMTP/API | Show configuration/readiness failure; pause outgoing work, preserve queued intent. |
| SMS | None required | Documented provider such as Twilio, subject to market/rules | Email/in-app remain available; no automatic paid SMS fallback. |
| WhatsApp | OS/manual sharing | Official business messaging API and approved sender/templates where required | Sharing link still works; automated delivery clearly unavailable. |
| Web/native push | In-app inbox and email | Standard browser push; platform-supported native push or configured intermediary | Denied permission is respected; no repeated nagging or false subscription. |
| File storage | Private local volume | S3-compatible storage | Core works locally; no public-object fallback. |
| Geocoding/maps | Manual venue/city and external map link | Approved geocoder with attribution and terms | Typed location works without geolocation or map API key. |
| Payments | Free tickets and explicit external contribution links | Stripe checkout with configured eligible merchant/platform mode | Paid checkout unavailable; never pretend an external payment is verified. |
| Video | Bounded private upload, worker pipeline where implemented | Optional managed processing adapter | Hide video posting until real safe processing exists; photos continue. |
| Calendar | Individual ICS and revocable subscription feed | Optional future OAuth calendar adapter | No Google/Apple account access required for ICS. |
| Group ordering | Shared supplies/checklist and external links | Documented authorized partner API | No combined delivery promise or invented successful order. |
| Monitoring | Structured logs and health endpoints | Opt-in error/metrics service | Local diagnostics remain available; no mandatory telemetry export. |

This list defines adapter choices, not proof that every provider has been integrated or is available in every country. Verify current documentation, maintenance, pricing and terms at implementation time. Do not commit to a paid provider simply because a demo SDK exists.

## Payment account modes

**Single-merchant deployment:** One legitimate seller account handles its own events. The operator must control that merchant account. Do not use this mode to collect unrelated organizers' funds into the operator's account without an appropriate approved model.

**Multi-organizer platform:** Each seller onboards through a supported connected-account/platform arrangement. Account status, allowed countries/currencies, charges/payouts enablement, ownership, fee model, dispute responsibilities and refunds must be visible. Source: Stripe Connect documentation [S07].

**Country readiness:** The owner's location does not establish merchant eligibility. Verify the actual legal entity, account country and provider support before live activation [S09]. Do not assume a Bangladesh-based owner can open a domestic Stripe merchant account, and do not invent residency/company details to bypass restrictions. Another regional provider may be added only through a genuinely supported, independently tested adapter.

Use hosted checkout so the application does not collect raw card details. Server-side immutable quotes define currency, line items, tax, fees and total. Amounts use currency-specific minor-unit rules, not floating-point arithmetic or an assumption that every currency has two decimals.

The initial supported payment-method set must match the implemented settlement model. An asynchronous method is not automatically supported because checkout can display it. Tax calculation/remittance, refunds and processor fees depend on the chosen account/provider arrangement; there is no universal promise that the application handles every jurisdiction's obligations.

Approval-before-pay is the default. Optional authorization/capture must track the provider's actual capture deadline and handle expiry [S08]. Never store an indefinite hold or issue a ticket merely from a browser redirect.

## Adapter interface requirements

Every adapter reports capabilities, configuration readiness and environment (`local`, `sandbox`, `live`). Methods accept stable idempotency/correlation identifiers where supported. Normalize success, permanent failure, retryable failure and unknown outcome without discarding provider identifiers.

Use bounded retries with backoff and jitter, timeouts, a dead-letter/manual-review path, and a kill switch. For providers without idempotent sends, an unknown delivery outcome needs an explicit policy; endless retries can spam a recipient. Keep provider response excerpts redacted.

Validate webhooks using the current provider SDK, raw body, signature and endpoint/account scope [S10]. Deduplicate durably and reconcile state; do not trust event arrival order. Define whether the acknowledgement means receipt stored or operation completed.

## Money and consent controls

Operator configuration includes daily/monthly send budgets, per-account quotas, storage limits and provider-wide pause. Show a recipient/cost preview before expensive batch operations. Never enable automatic paid top-ups, acquire subscriptions, register senders, accept contracts, or create live accounts on the owner's behalf without approval.

Email invitations must state who invited the recipient and provide host-specific opt-out where appropriate. Bounce/complaint suppression applies across queued retries. Do not interpret possession of a CSV address as consent to marketing.

## Integration completion record

For each provider, keep SDK/version, canonical docs, capability flags, test mode, test date, redacted evidence, failure/retry cases, known limitations, configuration checklist and activation approval. Contract tests are necessary but do not prove real delivery. The UI must never claim an untested provider works in a user's region.
