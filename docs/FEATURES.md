# Feature requirements catalog

These are requirements for the proposed product, not claims that the application has already been built or that Partiful implements each behavior identically.

Each requirement is mandatory within its named phase unless its wording explicitly makes activation optional or dependent on an external provider. Optional activation does not authorize a fake implementation. See FEATURE_COVERAGE.md for parity decisions.

## FND: Project foundations and open-source delivery (P0)

### FND-001 - Reproducible local development

**Acceptance:** A clean checkout starts the web app, worker, PostgreSQL, and local email capture using documented commands without any paid credentials.

### FND-002 - Version and dependency review

**Acceptance:** Record exact supported runtime and package versions, licenses, security advisories, and lockfile; no floating production tags or beta packages without an ADR.

### FND-003 - Persistent domain boundaries

**Acceptance:** Web handlers and worker jobs call the same domain services; UI code cannot import a database client or perform authorization by itself.

### FND-004 - Real integration-test database

**Acceptance:** Tests run committed migrations against disposable PostgreSQL, not SQLite or only mocked repositories.

### FND-005 - Continuous integration

**Acceptance:** A pull request runs formatting, lint, strict type checking, unit and integration tests, build, dependency review, and the applicable browser suite.

### FND-006 - Baseline threat model

**Acceptance:** Enumerate guest links, authentication, private venues, contact imports, media, messages, money, and staff privileges before implementing their workflows.

### FND-007 - Evidence-based task tracker

**Acceptance:** Every feature maps to a task and tests; a done task requires command results and evidence, not a narrative success claim.

### FND-008 - Original identity and licensed assets

**Acceptance:** Use the Cool Events working name only as a placeholder; record licenses for code, icons, fonts, demo media, and themes; never reuse Partiful branding or scraped user content.

### FND-009 - Design system foundation

**Acceptance:** Reusable semantic tokens, accessible primitives, typography, form errors, skeletons, and responsive navigation exist before feature screens multiply.

### FND-010 - Fixture and clock control

**Acceptance:** Seed deterministic users and events, including Dhaka and DST time zones; tests can control time without arbitrary sleeps.

## AUTH: Accounts, guest identities, and personal settings (P1)

### AUTH-001 - Email code authentication

**Acceptance:** A one-time email code establishes a session after verification; expired, reused, brute-forced, or wrong-purpose codes are rejected without account enumeration.

### AUTH-002 - Low-friction guest RSVP

**Acceptance:** A recipient can verify email and RSVP in a browser without installing an app or choosing a password; an event-scoped guest identity is not a global account session.

### AUTH-003 - Optional account claim

**Acceptance:** A verified guest can create an account and claim matching participation records without duplicate attendance or silently merging another person's records.

### AUTH-004 - Session management

**Acceptance:** Users can log out of one or all sessions; revocation is enforced by the server and sensitive responses are not cached by the PWA.

### AUTH-005 - Profile editing

**Acceptance:** Users can edit display name, sanitized avatar, short bio, optional month/day birthday, and allowlisted social links; contact details are private by default.

### AUTH-006 - Notification preferences

**Acceptance:** Users can control event, conversation, community, email, and push categories, and mute one event without losing required transactional receipts.

### AUTH-007 - Block and unblock

**Acceptance:** Blocking prevents new direct contact, invitations, and discoverability between the pair; existing payment obligations remain accessible through scoped receipts.

### AUTH-008 - Data export and deletion

**Acceptance:** A user can request a private export and deletion; ownership transfer and retained financial records are explained before final confirmation.

### AUTH-009 - Account recovery

**Acceptance:** A lost guest-management link can be replaced only after the contact address is verified again; account changes never trust a forwarded invite alone.

### AUTH-010 - Accessibility and display settings

**Acceptance:** Reduce Motion follows the operating system by default and can be overridden; light/dark preference and readable contrast persist across sessions.

## EVT: Event lifecycle and invitation pages (P1)

### EVT-001 - Create and save draft

**Acceptance:** A verified host can create an event, autosave a draft, leave, and reopen it without publishing or notifying anyone.

### EVT-002 - Title and description

**Acceptance:** Support a 120-character title and a sanitized rich description with links and simple lists; script markup never executes.

### EVT-003 - Date and time

**Acceptance:** Support start, optional end, IANA time zone, and date/time TBD; invalid or ambiguous local times require explicit resolution.

### EVT-004 - Physical and online location

**Acceptance:** Store public city/area separately from exact address or video URL; changing disclosure settings never relies on CSS hiding.

### EVT-005 - Event cover

**Acceptance:** Upload and crop a raster cover or bounded animated GIF, select a focal point, provide alt text, and fall back safely when processing fails.

### EVT-006 - Basic themes

**Acceptance:** Provide at least 12 original preset themes and readable title-font choices with live mobile/desktop preview.

### EVT-007 - Publish validation

**Acceptance:** Publishing validates required content, permissions, event mode, and dates; retries cannot create duplicate events.

### EVT-008 - Public, unlisted, and invite-only modes

**Acceptance:** The host explicitly chooses discoverability and access; default is unlisted with exact venue hidden until admission and a clear anyone-with-link warning.

### EVT-009 - Edit published event

**Acceptance:** Use optimistic version checks; materially changing time or location shows a notification preview rather than silently sending or losing another host's edits.

### EVT-010 - Clone event

**Acceptance:** Cloning copies settings and licensed design choices but not RSVPs, purchases, private guest answers, messages, media, or payment identifiers.

### EVT-011 - Cohost management

**Acceptance:** Owners can invite verified cohosts, choose their capabilities, revoke access, and transfer ownership through an explicit acceptance flow.

### EVT-012 - Host identity

**Acceptance:** Display a chosen host name and avatar without exposing login email; organization identity can replace it once organizations are implemented.

### EVT-013 - Cancel event

**Acceptance:** Cancellation immediately blocks new admission and schedules eligible notices and refund work; repeated cancellation is idempotent.

### EVT-014 - Delete and archive

**Acceptance:** Archive preserves authorized history; deletion hides the event and schedules retention-aware purge without destroying unsettled financial records.

### EVT-015 - Dashboard and history

**Acceptance:** Hosts and guests can distinguish drafts, invited, going, maybe, waitlisted, interested, past, canceled, and archived events.

### EVT-016 - External resources

**Acceptance:** Allow labeled HTTPS links for playlists, registries, wishlists, documents, and other resources with safe outbound navigation.

## INV: Invitations and sharing (P1)

### INV-001 - Shareable event links

**Acceptance:** Public links and revocable unlisted/invite-only grants are distinct; leaking an event link never grants host or guest-management privileges.

### INV-002 - Native share sheet and copy

**Acceptance:** Copy link and use supported browser share APIs with a fallback; sharing does not imply a provider message was delivered.

### INV-003 - Email invitations

**Acceptance:** Preview recipients and text before sending; issue recipient-specific invitation records and deduplicated delivery jobs.

### INV-004 - Bulk guest import

**Acceptance:** Import UTF-8 CSV with name and email, preview invalid/duplicate rows, enforce size limits, and neutralize spreadsheet formula injection on exports.

### INV-005 - Invitation tracking

**Acceptance:** Show invited, delivered when confirmed, bounced, suppressed, accepted, and failed separately; absence of bounce is not proof of delivery or reading.

### INV-006 - Share QR code

**Acceptance:** Generate a downloadable invitation QR that encodes only an event-view link, never a privileged management token.

### INV-007 - Resend and revoke

**Acceptance:** Rate-limited resend reuses the invitation identity and rotates credentials as needed; revoke invalidates future access without editing historical audit records.

### INV-008 - Past-event reinvitation

**Acceptance:** An authorized host can select previous audiences and filter RSVP categories; new outreach checks opt-outs and does not copy hidden questionnaire answers.

### INV-009 - Manual channel sharing

**Acceptance:** Provide email, SMS, WhatsApp, and generic copy/share handoffs; opening a share app is not native API integration.

### INV-010 - Recipient privacy

**Acceptance:** Invitations are sent individually, never exposing other email addresses in CC, logs, public guest lists, or link previews.

## PRV: Event privacy and access settings (P2)

### PRV-001 - Password-protected viewing

**Acceptance:** An event may require a separately hashed password in addition to its normal access policy; throttling and expiring view grants prevent brute-force or permanent bypass.

### PRV-002 - Guest-list visibility

**Acceptance:** Choose admitted-guests-only visibility, host-only visibility, or approved public visibility; the server projection omits unauthorized records entirely.

### PRV-003 - Anonymized guests

**Acceptance:** Anonymized mode uses event-local nonidentifying placeholders and no linkable profile IDs, avatars, or message mentions that defeat the setting.

### PRV-004 - Hide attendee counts

**Acceptance:** Hidden counts remain hidden in list pagination, API metadata, feeds, previews, search snippets, and badges, not only the rendered heading.

### PRV-005 - Venue disclosure levels

**Acceptance:** Choose public area only, exact location after confirmed admission, or explicit host-controlled reveal; pending, waitlisted, and declined participants do not inherit confirmed access.

### PRV-006 - Guest invitation control

**Acceptance:** Hosts can permit or forbid guest-generated invitations; new invitees still obey passwords, approval, capacity, and invite-only identity requirements.

### PRV-007 - Preview privacy

**Acceptance:** Anonymous previews, social unfurl bots, and search engines see only an intentionally public projection, with generic previews for protected events.

### PRV-008 - Immediate revocation

**Acceptance:** Membership removal, invitation revocation, blocks, and role changes invalidate server authorization immediately; any signed asset URL residual access is bounded and disclosed.

### PRV-009 - Host-specific opt-out

**Acceptance:** Recipients can stop future invitations from one host without blocking logistics for a separate event they have explicitly joined.

### PRV-010 - Private settings previews

**Acceptance:** Hosts can inspect the page as anonymous, invited, pending, admitted, and removed audiences using safe synthetic projections, never by impersonating a real account.

## RSV: RSVP, capacity, approval, and attendance (P2)

### RSV-001 - Going, Maybe, and Declined

**Acceptance:** Guests can submit and change intent; confirmed counts include only admitted Going parties and not Maybe or pending requests.

### RSV-002 - Guest list views

**Acceptance:** Hosts see authorized status filters and search; guests see only the configured public projection, never pending or declined contacts by accident.

### RSV-003 - Plus-ones

**Acceptance:** Hosts set a limit and optional name requirement; party size is one plus guests, and every attendee consumes capacity where applicable.

### RSV-004 - Disable Maybe or plus-ones

**Acceptance:** A settings change prevents new disallowed responses while preserving existing records and explaining any reconciliation required.

### RSV-005 - RSVP open and deadline

**Acceptance:** Closing registration or reaching the deadline blocks new admission and party-size increases but still allows withdrawal and ticket access.

### RSV-006 - Capacity enforcement

**Acceptance:** Concurrent admissions lock the same capacity record; confirmed seats plus active holds never exceed the configured limit.

### RSV-007 - Guest approval

**Acceptance:** Pending Going requests reserve no seats; approval admits or waitlists atomically, and rejection does not disclose private venue details.

### RSV-008 - Bulk approval

**Acceptance:** A bulk action processes each guest with the same authorization and capacity rules and reports partial failures without claiming all were admitted.

### RSV-009 - Automatic waitlist

**Acceptance:** Eligible Going requests enter an ordered queue; no new registration bypasses a waiting party with equal admission rights.

### RSV-010 - Waitlist promotion

**Acceptance:** Free-event promotion is atomic and FIFO by eligible enqueue time; an oversized head party is not silently skipped.

### RSV-011 - Manual promotion

**Acceptance:** An authorized override changes queue order with an audit reason but never exceeds capacity; raising capacity is a separate action.

### RSV-012 - Waitlist and approval together

**Acceptance:** Only approved requests are promotable; pending requests and rejected requests cannot acquire seats through the promotion worker.

### RSV-013 - Party-size edits

**Acceptance:** Reducing party size releases seats; increasing it succeeds only when the delta fits without bypassing the waitlist, otherwise the old booking remains intact.

### RSV-014 - Host-assisted RSVP

**Acceptance:** A host may correct a record with an audit entry but cannot impersonate identity verification, consent, or a ticket payment.

### RSV-015 - Remove participant

**Acceptance:** Removal revokes event grants, posting rights, and future admission; paid tickets follow explicit refund and cancellation policy.

### RSV-016 - Guest export

**Acceptance:** CSV contains only role-authorized fields, selected statuses, questionnaire answers, and check-in state; export links are private and short-lived.

### RSV-017 - Manual check-in

**Acceptance:** For free events, authorized staff can search and check in individual attendees, undo an error, and see who performed each action.

### RSV-018 - Reconfirmation after reschedule

**Acceptance:** A major change can request reconfirmation; existing seats are not silently canceled and the host chooses a disclosed response deadline.

## QST: Questions and scheduling polls (P2)

### QST-001 - RSVP questionnaire

**Acceptance:** Hosts add required or optional short text, long text, single-choice, multiple-choice, and dropdown questions with clear limits.

### QST-002 - Private answers

**Acceptance:** Only the responding participant and explicitly authorized hosts see answers; guest-list visibility never makes questionnaire answers public.

### QST-003 - Question versioning

**Acceptance:** Changing or removing a question preserves previous answer context; responses reference a stable question version.

### QST-004 - Response editing

**Acceptance:** Participants can update permitted answers until the configured cutoff without creating a second registration.

### QST-005 - Scheduling poll

**Acceptance:** A host can create a date/time poll with multiple slots, IANA zone, and Yes/Maybe/No responses before fixing the event date.

### QST-006 - Poll access and privacy

**Acceptance:** Poll access follows event access; availability is host-only by default and a setting controls aggregate participant visibility.

### QST-007 - Finalize poll

**Acceptance:** Finalizing one slot is idempotent, sets event time, and asks people to confirm attendance unless they previously opted into automatic RSVP conversion.

### QST-008 - Poll notifications

**Acceptance:** Send one deduplicated final-date update to eligible participants; changing the choice requires an explicit event edit flow.

## CAL: Calendars and reminders (P2)

### CAL-001 - Single-event calendar export

**Acceptance:** Generate a valid ICS file with stable UID, sequence, cancellation status, escaped text, and timezone-correct start/end.

### CAL-002 - Private calendar subscription

**Acceptance:** Provide a revocable high-entropy read-only feed URL and selectable event categories; the URL is treated as a bearer secret.

### CAL-003 - Calendar privacy

**Acceptance:** Feeds reveal only what their owner may see and never acquire exact venues through public cache or removed-event records.

### CAL-004 - Calendar updates

**Acceptance:** Reschedule and cancellation update existing UIDs instead of creating duplicate events; explain that external refresh is provider-controlled.

### CAL-005 - Upcoming calendar view

**Acceptance:** Offer accessible agenda and month views with filters and distinguish viewer time zone from event time zone.

### CAL-006 - Configurable automatic reminders

**Acceptance:** Hosts choose relative schedules with sensible defaults; recipients choose channels and can mute reminders.

### CAL-007 - Reminder rescheduling

**Acceptance:** Changing time invalidates stale scheduled jobs using a schedule version; workers recheck eligibility and cancellation before sending.

### CAL-008 - Reminder deduplication

**Acceptance:** Retries and overlapping scheduler runs produce one logical reminder per recipient/channel/schedule version; provider ambiguity is recorded honestly.

## MSG: Announcements and event conversations (P3)

### MSG-001 - Broadcast composer

**Acceptance:** Authorized hosts can draft announcements with text and one processed image, preview recipients, and send to selected RSVP or check-in segments.

### MSG-002 - Scheduled announcements

**Acceptance:** Schedule, edit, or cancel an unsent announcement; a sent message cannot be unsent from external inboxes.

### MSG-003 - Send limits and budgets

**Acceptance:** Per-event and per-instance rate limits and provider cost caps are enforced before dispatch; counts and limits are configurable, not hardcoded Partiful quotas.

### MSG-004 - Broadcast activity entry

**Acceptance:** An announcement can appear in the event feed; hiding it there does not imply recall from email or push.

### MSG-005 - Event comments

**Acceptance:** Admitted participants and hosts can post text, reply in threads, react with approved emoji, and delete their own contributions.

### MSG-006 - Mentions

**Acceptance:** Mentions resolve only currently visible event participants; notifications respect access, blocks, and mutes.

### MSG-007 - Moderation controls

**Acceptance:** Hosts can remove content, lock conversations, and restrict posting; moderation cannot silently edit someone else's words.

### MSG-008 - Notification inbox

**Acceptance:** Persist in-app notifications with unread state and links whose target is authorized again when opened.

### MSG-009 - Email delivery resilience

**Acceptance:** SMTP transport uses a durable outbox, retries, bounces where supported, suppression, and clear unknown-delivery states.

### MSG-010 - Web push

**Acceptance:** Opt-in browser push uses configured keys and support detection; unsupported or denied browsers retain email and in-app notifications.

### MSG-011 - Timeline controls

**Acceptance:** Hosts can show or hide activity timestamps in the guest projection while retaining internal audit timestamps.

### MSG-012 - Post-event messaging

**Acceptance:** Allow bounded post-event communications according to instance retention and opt-out policy; no unlimited historical spam.

## MED: Event photos and media handling (P3)

### MED-001 - Shared photo album

**Acceptance:** Eligible attendees can upload photos and browse paginated thumbnails; hosts can disable future guest uploads.

### MED-002 - Secure upload pipeline

**Acceptance:** Enforce file signature, size, image dimensions, frame limits, quotas, quarantine, and ownership before media becomes visible.

### MED-003 - Metadata removal

**Acceptance:** Strip GPS and identifying EXIF from served variants and sanitized full-resolution downloads; do not expose raw uploads as originals.

### MED-004 - Image processing

**Acceptance:** Produce responsive variants asynchronously, preserve orientation and crop intent, and show recoverable processing failures.

### MED-005 - Per-photo access

**Acceptance:** Recheck membership and event privacy on media access; original storage objects and derivative filenames are not publicly enumerable.

### MED-006 - Photo deletion

**Acceptance:** Uploaders and authorized moderators can delete media; variants and exports are invalidated according to a documented maximum exposure window.

### MED-007 - Single and album downloads

**Acceptance:** Generate authorized individual downloads and bounded asynchronous ZIP exports; huge albums do not block a request thread.

### MED-008 - Optional album filter

**Acceptance:** Apply a reversible preset to display/download derivatives without changing the sanitized source image.

### MED-009 - Animated media safeguards

**Acceptance:** GIF effects and looping media respect Reduce Motion and pause controls; processing rejects decompression bombs.

### MED-010 - Storage quota reporting

**Acceptance:** Hosts and operators can see usage and actionable quota failures without seeing another tenant's media or private filenames.

## DSN: Expressive design and profile customization (P3)

### DSN-001 - Expanded theme library

**Acceptance:** Provide at least 24 original tested event themes across occasions and aesthetics, searchable by tags.

### DSN-002 - Custom color and title type

**Acceptance:** Hosts can adjust approved colors and fonts within contrast guardrails; body text remains readable across every theme.

### DSN-003 - Decorative effects

**Acceptance:** Allow bounded optional confetti, gradients, or particles without intercepting input; motion is disabled when requested.

### DSN-004 - Design preview

**Acceptance:** Preview narrow mobile, wide mobile, tablet, and desktop layouts before publishing; preview cannot expose an unpublished event publicly.

### DSN-005 - Reusable design presets

**Acceptance:** Hosts can save and reuse design settings without copying guest data or requiring a subscription.

### DSN-006 - Community-made themes

**Acceptance:** Offer a moderated original-theme contribution workflow with license metadata and no arbitrary JavaScript or remote CSS.

### DSN-007 - Theme export and import

**Acceptance:** Versioned validated JSON theme bundles can be imported without executable content or unrestricted remote URLs.

### DSN-008 - Profile appearance

**Acceptance:** Allow safe profile font, color, decorative avatar accessories, featured links, and photos within privacy settings and storage limits.

## SOC: Mutual connections and direct messaging (P4)

### SOC-001 - Opt-in social discovery

**Acceptance:** Users choose whether shared-event relationships can make them discoverable; mere contact upload or secret attendance does not force a public connection.

### SOC-002 - Shared-event mutuals

**Acceptance:** Compute mutual connections only from mutually permitted event participation and hide relationship evidence after access or consent changes.

### SOC-003 - Profile visit and counts

**Acceptance:** Display only authorized profile fields and privacy-safe hosted/attended counts; counts must not reveal hidden private events.

### SOC-004 - Invite mutuals

**Acceptance:** Hosts or guests with invite permission can invite eligible mutuals without receiving their raw contact addresses.

### SOC-005 - Direct-message requests

**Acceptance:** A new conversation begins as a request with configurable limits; acceptance is required before unrestricted messages.

### SOC-006 - Message history

**Acceptance:** Persist authorized one-to-one conversations with pagination, send failures, edited/deleted states, and unread indicators.

### SOC-007 - Blocking and reporting

**Acceptance:** Blocking prevents new messages immediately; users can report a selected message with scoped evidence for moderation.

### SOC-008 - Playful nudge

**Acceptance:** An opt-in nonverbal nudge is rate limited, block-aware, and muted by default for unknown contacts.

### SOC-009 - Social notification control

**Acceptance:** Users can disable discovery, requests, nudges, and social notifications separately from event logistics.

### SOC-010 - Safe conversation previews

**Acceptance:** Push and lock-screen previews omit sensitive message text by default and never reveal private event titles to unapproved recipients.

## ORG: Organization identities and collaboration (P4)

### ORG-001 - Organization profiles

**Acceptance:** Create an organization with name, logo, bio, links, slug, and public event listing independent of a personal profile.

### ORG-002 - Organization membership

**Acceptance:** Owners invite admins, editors, and finance viewers with explicit capability boundaries and acceptance.

### ORG-003 - Identity switching

**Acceptance:** A user can choose personal or organization ownership while creating an event; author identity and owner identity remain auditable.

### ORG-004 - Organization event management

**Acceptance:** Authorized members can create, edit, archive, and delegate events belonging to the organization but not unrelated personal events.

### ORG-005 - Attach an existing event

**Acceptance:** Ownership transfer requires authority from both sides and explicit confirmation; merely adding a community reference never transfers ownership.

### ORG-006 - Remove administrator

**Acceptance:** Revocation takes effect on the next authorized request and invalidates relevant cached capabilities and staff grants.

### ORG-007 - Ownership continuity

**Acceptance:** The last owner cannot leave or delete their account until ownership is transferred or the organization is closed safely.

### ORG-008 - Organization closure

**Acceptance:** Public presence can be closed without destroying unpaid refunds, audit evidence, or other users' personal data.

## COM: Persistent communities (P4)

### COM-001 - Create public or private community

**Acceptance:** Set name, description, cover, rules, membership policy, and discoverability; private is the default.

### COM-002 - Join and invite

**Acceptance:** Support open join, request-to-join, and invitation-only membership with expiring revocable invitation grants.

### COM-003 - Community roles

**Acceptance:** Owners, admins, moderators, and members have explicit independent permissions; a community role is not an event-host role.

### COM-004 - Member directory

**Acceptance:** Authorized members can browse permitted profiles; exports and private contact details are unavailable to ordinary members.

### COM-005 - Posts and announcements

**Acceptance:** Members can post where allowed; admins can pin announcements and moderators can remove or lock content.

### COM-006 - Replies and reactions

**Acceptance:** Provide threaded replies and emoji reactions with pagination, edit/delete behavior, and abuse controls.

### COM-007 - Topic rooms

**Acceptance:** Authorized members can create rooms if policy allows; room membership and posting rules are enforced server-side.

### COM-008 - Room conversations

**Acceptance:** Persist chronological room messages with unread cursors, reconnect behavior, rate limits, and moderation.

### COM-009 - Community media

**Acceptance:** Support processed images and bounded video clips using the same secure media pipeline and declared quotas.

### COM-010 - Linked events

**Acceptance:** List past and future events without weakening each event's access policy; linking a private event cannot publish its location or attendees.

### COM-011 - Membership removal

**Acceptance:** Removal revokes community and room access; independently held event tickets follow their own rules rather than being destroyed.

### COM-012 - Community notifications

**Acceptance:** Members control posts, mentions, replies, events, and digest preferences with per-community mute.

## EXP: Public discovery and organizer following (P4)

### EXP-001 - Public event directory

**Acceptance:** Only published public discoverable events appear; private, unlisted, canceled, and moderator-hidden events are excluded.

### EXP-002 - Location and date filters

**Acceptance:** Use user-entered city or optional coarse location with date range and category filters; never require precise geolocation.

### EXP-003 - Search

**Acceptance:** Search permitted titles, descriptions, and organizer names with pagination; hidden fields cannot influence snippets or suggestions.

### EXP-004 - Interested state

**Acceptance:** A person can bookmark an event as Interested without reserving a seat, buying a ticket, or notifying other guests.

### EXP-005 - Organizer following

**Acceptance:** Users can opt into future public event notices from an organizer and unsubscribe independently.

### EXP-006 - Featuring workflow

**Acceptance:** Hosts can submit public events for editorial review; operators approve and audit featuring without selling undisclosed rank.

### EXP-007 - Public metadata

**Acceptance:** Provide safe link previews, canonical URLs, sitemap entries, and structured data only for appropriately public content.

### EXP-008 - Spam-resistant discovery

**Acceptance:** Apply publication quotas, reporting, moderator removal, and clear unavailable-event states; no recommendation model is required.

## PAY: Payments, contributions, and financial integrity (P5)

### PAY-001 - Optional payments capability

**Acceptance:** Free events run with no payment credentials; paid checkout remains hidden and returns a capability error until an eligible provider configuration is verified.

### PAY-002 - Organizer payment onboarding

**Acceptance:** For multi-organizer deployments use a supported connected-account flow; do not route unrelated organizers through the operator's ordinary merchant account.

### PAY-003 - Single-merchant mode

**Acceptance:** A private single-organizer deployment may configure its own merchant account with clearly limited ownership and no marketplace payout claims.

### PAY-004 - Hosted checkout

**Acceptance:** Use provider-hosted card collection and supported wallet methods; no card data passes through application databases or logs.

### PAY-005 - Immutable price quote

**Acceptance:** Store currency, per-item amount, tax/fee treatment, discount allocation, rounding, and quote version in integer minor units before checkout.

### PAY-006 - External contributions

**Acceptance:** Allow labeled external payment links with fixed or suggested amounts and currency; self-reported contributions are explicitly unverified.

### PAY-007 - Verified webhook processing

**Acceptance:** Verify signature on raw request bytes, validate provider account/mode, deduplicate delivery, persist receipt, and process through monotonic transitions.

### PAY-008 - Financial reconciliation

**Acceptance:** Compare unresolved application payments with provider state, detect contradictions, and alert rather than silently guessing paid or refunded.

### PAY-009 - Refund requests

**Acceptance:** An authorized host can refund selected refundable ticket items; retries cannot refund twice and UI distinguishes requested, pending, succeeded, and failed.

### PAY-010 - Cancellation refunds

**Acceptance:** Event cancellation queues eligible refunds and reports outstanding failures; tickets become invalid immediately and funds are not reported returned before confirmation.

### PAY-011 - Revenue and payout reporting

**Acceptance:** Show gross sales, discounts, refunds, provider fees when known, and net estimates separately; bank payout timing comes from the provider.

### PAY-012 - Disputes and failures

**Acceptance:** Record disputed, failed, and reversed charges with restricted access; notify the organizer and prevent invalid admission according to an explicit policy.

### PAY-013 - Country and currency eligibility

**Acceptance:** Provider capabilities are checked per organizer and currency; unsupported operators can still use free events and external contribution links.

### PAY-014 - Live-money approval gate

**Acceptance:** Live keys, real charges, payout operations, tax settings, and refund policy require an operator-approved staging checklist; tests use sandbox money.

## TKT: Ticket inventory, promotions, and check-in (P5)

### TKT-001 - Ticket tiers

**Acceptance:** Create free or paid tiers with names, descriptions, price, inventory, per-order limit, hidden visibility, and sale windows.

### TKT-002 - Event and tier capacity

**Acceptance:** Lock event and tier capacity in deterministic order; every issued ticket consumes one seat and no plus-one bypass is allowed.

### TKT-003 - Inventory reservations

**Acceptance:** Checkout holds have explicit expiration and provider reconciliation; inventory is not re-sold while payment completion remains uncertain.

### TKT-004 - Discount codes

**Acceptance:** Support fixed or percentage discounts, eligible tiers, start/end dates, redemption caps, case policy, and nonstacking by default.

### TKT-005 - Atomic promo redemption

**Acceptance:** Concurrent checkout cannot exceed redemption caps; abandoned reservations are released according to the same lifecycle as inventory.

### TKT-006 - Free-ticket fulfillment

**Acceptance:** Zero-price orders produce valid tickets without calling a payment provider while preserving the inventory and authorization rules.

### TKT-007 - Approval before payment

**Acceptance:** Default paid admission is approve then pay using a time-limited offer; expired offers release seats and cannot charge silently.

### TKT-008 - Optional authorization and capture

**Acceptance:** Only a capable adapter may hold funds before approval; authorization expiry, rejection, capture failure, and refund states must be tested before enabling.

### TKT-009 - Order confirmation

**Acceptance:** A successful redirect alone never issues tickets; verified server-side payment state or a committed zero-price transaction is required.

### TKT-010 - Per-attendee tickets

**Acceptance:** Generate one opaque revocable ticket credential per seat, present an order wallet, and let the owner retrieve it after verification without a native app.

### TKT-011 - Ticket editing boundaries

**Acceptance:** Changing tier price affects future quotes only; sold ticket records retain immutable names, price snapshots, and audit history.

### TKT-012 - Ticket waitlist

**Acceptance:** Paid waitlist promotion creates a checkout offer rather than silently charging; unclaimed offers expire and the next eligible party is notified.

### TKT-013 - QR scanner

**Acceptance:** Authorized online staff scan QR codes, see minimal attendee and tier information, and receive distinct valid, duplicate, refunded, revoked, and wrong-event results.

### TKT-014 - Atomic check-in

**Acceptance:** Two simultaneous scans of one credential produce one successful admission and one already-used response.

### TKT-015 - Manual ticket lookup

**Acceptance:** Staff can search permitted names and references when a guest's phone is unavailable without viewing contact details or financial exports.

### TKT-016 - Staff-only grants

**Acceptance:** Hosts can issue event-scoped expiring check-in access; link redemption requires staff authentication and cannot grant editing, payout, or export privileges.

### TKT-017 - Undo and audit check-in

**Acceptance:** Authorized staff can undo a mistaken scan with a reason; both original and reversal remain auditable.

### TKT-018 - Partial party arrival

**Acceptance:** Tickets within an order are checked in independently; checking in one person never checks in absent companions.

### TKT-019 - Ticket receipt and refund status

**Acceptance:** Buyers can see their own receipts and refund progress even after event removal, while private discussion access remains revoked.

## CRD: Digital cards (P6)

### CRD-001 - Card creation

**Acceptance:** Create a standalone card with title, message, licensed template, cover, fonts, colors, and effects without an RSVP or attendance record.

### CRD-002 - Card share and viewing

**Acceptance:** A revocable read-only link lets a recipient view without installing an app or creating an account.

### CRD-003 - Co-signing

**Acceptance:** Separate contributor grants permit adding a signature/message but do not grant edit/delete rights to other signatures or the card itself.

### CRD-004 - Card moderation

**Acceptance:** The creator can remove abusive contributions, lock signing, and control whether contributors see others' messages before delivery.

### CRD-005 - Card edits and deletion

**Acceptance:** Edits are versioned and deletion revokes published access; no false claim of removing screenshots or already forwarded content.

### CRD-006 - Card history and export

**Acceptance:** Creators can find sent/draft cards; recipients may explicitly save a reference; optional image export uses safe rendering and licensed assets.

## PLN: Group plans, recurrence, and recaps (P6)

### PLN-001 - Lightweight group plan

**Acceptance:** Create a plan with title, emoji, time zone, time, optional location and notes, participants, and no RSVP ceremony.

### PLN-002 - Shared plan editing

**Acceptance:** Members may edit according to policy with conflict detection and an audit trail; there remains an accountable creator for abuse and deletion.

### PLN-003 - Plan invitations and leaving

**Acceptance:** Members can invite where permitted and leave without deleting everyone else's plan; blocked users cannot be re-added by retry.

### PLN-004 - Group reminders

**Acceptance:** Schedule participant reminders with reschedule, cancellation, mute, deduplication, and optional calendar inclusion.

### PLN-005 - Recurring event series

**Acceptance:** Create recurring occurrences using a restricted validated recurrence rule; each occurrence has independent attendance and a stable series link.

### PLN-006 - Occurrence edits

**Acceptance:** Clearly distinguish this occurrence from future occurrences; existing paid orders are never silently moved or repriced.

### PLN-007 - Annual personal recap

**Acceptance:** Opt-in recap uses accurate hosted/attended metrics and repeat connections without revealing other users' hidden attendance.

### PLN-008 - Shareable recap cards

**Acceptance:** Users preview a privacy-safe card before sharing; fictional personality labels are clearly playful and not inferred sensitive traits.

## EXT: Optional parity experiments and partner extensions (P6)

### EXT-001 - Privacy-safe pre-RSVP preview

**Acceptance:** A host may expose a coarse area and permitted guest preview, but no subscription or user role can bypass password, approval, or hidden-list rules.

### EXT-002 - Optional mutual interest

**Acceptance:** An instance may enable an adult-only opt-in mutual-interest experiment; identities reveal only on reciprocal consent and blocks/revocations are enforced.

### EXT-003 - Interest experiment safeguards

**Acceptance:** No notification discloses event clues or sender counts that enable triangulation; use rate limits, deletion, reporting, and an off switch.

### EXT-004 - Shared supplies list

**Acceptance:** Provide a collaborative item list with quantities, assignments, contribution notes, and optional external merchant links.

### EXT-005 - Partner group order adapter

**Acceptance:** A real group-order integration is provider-gated; without approved API credentials the UI offers only the working shared supplies list and never simulates delivery or payment.

### EXT-006 - Customization without paywall

**Acceptance:** Theme, profile, and effect features remain available in self-hosted code; resource quotas are disclosed, not disguised as proprietary feature locks.

### EXT-007 - Optional managed-hosting entitlements

**Acceptance:** Any future hosted billing stays separate from guest access/privacy and must not be required for a complete self-hosted deployment.

## AUX: Optional authentication and profile extensions (P6)

### AUX-001 - Phone verification and login

**Acceptance:** An enabled SMS adapter can verify and authenticate a phone identity using supported library flows; email-only instances remain fully usable.

### AUX-002 - Contact identity changes

**Acceptance:** Changing email or phone requires recent authentication plus verification of the new identifier; do not silently merge accounts when the new contact is already owned.

### AUX-003 - Optional social sign-in

**Acceptance:** Configured OAuth providers use supported auth-library flows with exact redirects, state protection, verified identity checks, and safe account-linking confirmation.

### AUX-004 - Stronger privileged authentication

**Acceptance:** Owners, finance operators, and instance administrators can enroll a supported second factor or passkey and satisfy step-up checks before sensitive actions.

### AUX-005 - Private birthday and activity fields

**Acceptance:** Birthdays and activity summaries have field-level visibility settings; exact age and hidden-event counts are never exposed by default.

### AUX-006 - Saved guest groups

**Acceptance:** An organizer can save a reusable audience they are authorized to contact, update it, and export it without bypassing unsubscribe or block policies.

### AUX-007 - Configurable RSVP appearance

**Acceptance:** Choose accessible text plus emoji/icon/seasonal button styles while preserving the same semantic states and keyboard behavior.

## INT: Optional delivery channels and import/export interfaces (P6)

### INT-001 - SMS transport adapter

**Acceptance:** An operator-configured provider supports explicit recipient consent, delivery status where available, suppression, rate limits, and a hard cost cap.

### INT-002 - WhatsApp business adapter

**Acceptance:** Use only a supported provider business API and approved templates/permissions where applicable; personal-account browser automation is not a delivery backend.

### INT-003 - Provider-independent notifications

**Acceptance:** Email, push, SMS, and WhatsApp implement the same logical-notification contract without promising identical capabilities.

### INT-004 - Import and export portability

**Acceptance:** Export own event/guest data and import a documented CSV/JSON format; preserve provenance and reject malicious content and unowned records.

### INT-005 - Outbound webhooks

**Acceptance:** Optional signed versioned webhooks deliver authorized event changes with retries, secret rotation, deduplication IDs, and SSRF-safe endpoint validation.

### INT-006 - Programmatic API credentials

**Acceptance:** Optional scoped revocable API tokens access documented endpoints with per-token rate limits and audit logs; no global admin token is exposed to browsers.

## ADM: Privacy, safety, and operator controls (P7)

### ADM-001 - Permissions regression suite

**Acceptance:** Every read, write, export, media route, stream, calendar feed, and background job is covered by deny-by-default authorization tests.

### ADM-002 - Reporting workflow

**Acceptance:** Users can report events, profiles, comments, photos, and messages with minimal evidence; triage permissions do not expose unrelated private data.

### ADM-003 - Moderation console

**Acceptance:** Operators can review reports, suspend content/accounts, record reasons, and support an appeal or correction trail.

### ADM-004 - Abuse rate limits

**Acceptance:** Distributed limits protect OTP, invitations, searches, uploads, comments, DMs, RSVP, checkout, and QR scans without trusting client identity fields.

### ADM-005 - Privacy disclosures

**Acceptance:** Explain link visibility, exact-address visibility, exports, retention, processors, notifications, and contact handling in plain language.

### ADM-006 - Retention and erasure

**Acceptance:** Retention jobs cover source media, derivatives, ZIPs, notifications, contact imports, expired grants, and deleted records; regulated financial retention is configured by the operator.

### ADM-007 - Privileged action audit

**Acceptance:** Record actor, scope, action, reason, outcome, and timestamp for role changes, refunds, removals, exports, and moderation without storing secrets or full message bodies.

### ADM-008 - Provider budget dashboard

**Acceptance:** Expose mail volume, SMS budget, storage, and processing limits; a circuit breaker stops optional paid delivery without blocking guest access.

### ADM-009 - Accessibility release audit

**Acceptance:** Test keyboard operation, screen-reader labels, focus, contrast, zoom, errors, touch targets, and reduced motion against the chosen WCAG 2.2 AA target.

### ADM-010 - Security review gate

**Acceptance:** No known exploitable critical/high issue is silently accepted; document independent review, fixes, remaining risk, and explicit launch approval.

## OPS: Production operations and self-hosting (P7)

### OPS-001 - Production Docker deployment

**Acceptance:** A documented Compose deployment uses TLS reverse proxy, nonroot app containers, persistent volumes, health checks, and no publicly exposed database or mail-capture ports.

### OPS-002 - Storage backends

**Acceptance:** Support local persistent disk for a single host and an S3-compatible private backend; credentials and storage URLs remain server-only.

### OPS-003 - Backup and restore

**Acceptance:** Encrypted database and media backups are restored into an empty environment and verified with event, image, ticket, and job consistency checks.

### OPS-004 - Migration safety

**Acceptance:** Migrations are reviewed, versioned, tested from the previous release, and run as a one-shot privileged job rather than racing at every web startup.

### OPS-005 - Recovery and rollback

**Acceptance:** Document forward-fix/rollback compatibility, outage recovery, job replay, webhook replay, and a kill switch for paid checkout and outbound messaging.

### OPS-006 - Observability

**Acceptance:** Structured redacted logs, request IDs, latency/error metrics, worker lag, failed-job alerts, and reconciliation alerts are available without mandatory third-party telemetry.

### OPS-007 - Fresh install and upgrade docs

**Acceptance:** A new contributor can install, seed demo data, run tests, deploy, upgrade, and uninstall while preserving or deliberately removing data.

### OPS-008 - Supply-chain controls

**Acceptance:** Pin lockfiles and container digests for releases, generate an SBOM, scan dependencies/secrets, and document license obligations and security reporting.

### OPS-009 - Capacity and performance tests

**Acceptance:** Publish measured results on a named baseline with realistic guest/media data; do not claim unlimited users or capacity from a small smoke test.

### OPS-010 - Release artifacts

**Acceptance:** Publish source, versioned containers, changelog, licenses, sample configuration, and migration notes only after explicit authorization to publish.

## NAT: Native iOS and Android parity (P8)

### NAT-001 - Shared domain API

**Acceptance:** An Expo/React Native client consumes the existing versioned API and contracts without importing server database code or duplicating admission logic.

### NAT-002 - Native authentication

**Acceptance:** Use supported secure storage, deep links, and verified account flows; event-view grants and login grants remain different credential types.

### NAT-003 - Core native journeys

**Acceptance:** Creating an event, receiving an invite, RSVP, questionnaire, waitlist, messaging, and album access work on real supported iOS and Android devices.

### NAT-004 - Native push notifications

**Acceptance:** Configure provider credentials explicitly, ask permission contextually, handle token rotation, and verify access after a notification is opened.

### NAT-005 - Selective contacts

**Acceptance:** Search address books on-device after permission; upload only explicitly selected invitees and show local nicknames privately, never syncing an entire address book by default.

### NAT-006 - Camera and QR

**Acceptance:** Native camera scanning supports online authoritative check-in with permission-denied and low-light fallback; offline scans are not claimed as globally safe.

### NAT-007 - Native media sharing

**Acceptance:** Upload photos with permission controls, share events/cards, save permitted album exports, and revoke media access consistently with the web.

### NAT-008 - App appearance

**Acceptance:** Support platform-permitted icon choices, themes, and profile accessories; unsupported OS customization is clearly omitted rather than emulated deceptively.

### NAT-009 - Communities and social parity

**Acceptance:** Native clients support authorized community posts/rooms, mutuals, DM requests, cards, plans, and available discovery flows.

### NAT-010 - Device testing and store readiness

**Acceptance:** Produce device-level accessibility, push, deep-link, permission, and release-build evidence; store submission, signing accounts, and purchases need owner approval.
