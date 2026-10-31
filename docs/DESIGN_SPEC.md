# Design and interaction specification

## Product character

The invitation is the product's center. Make it warm, expressive, and easy to understand on a phone. Host tools should be calm and legible. Do not replace this with a generic analytics dashboard, copy Partiful's visual identity, or bury event creation under enterprise setup.

Use an original design system. Theme artwork must be original or appropriately licensed, with provenance in an asset manifest. No downloaded proprietary poster catalog, copied illustrations, or redistributed unlicensed fonts.

## Baseline visual tokens

These are proposed project defaults, not extracted Partiful styles. The owner may revise the brand without rewriting domain components.

| Token | Starting value/policy |
|---|---|
| Page background | Warm off-white `#FAF8F3`; dark mode uses a separately tested semantic palette. |
| Main text | Deep ink `#202224`. |
| Primary action | Deep green `#245B49`, with contrast-tested foreground and hover/focus states. |
| Decorative accent | Coral `#E98168`, not automatically suitable as a small-text foreground. |
| Spacing scale | 4, 8, 12, 16, 24, 32, 48, 64 CSS pixels. |
| Controls | Minimum 44-pixel interactive target in product defaults; preserve accessible visible focus. |
| Corner scale | 8, 16, 24 pixels; pill shape reserved for chips/badges, not every surface. |
| Typography | Locally bundled, licensed variable sans for UI; limited licensed display choices for invitation headings. System fallbacks required. |
| Layout | Invitation content maximum about 720 pixels; wider host tools about 1200 pixels. |
| Motion | Short 120-200ms functional transitions; decorative effects opt-in, reduced-motion compliant, pausable. |

Use semantic tokens such as `surface`, `text-muted`, `danger`, and `focus`, not copied hex values throughout components. Verify actual contrast rather than trusting the proposed palette. Host-selected themes must preserve readable controls, form errors, focus, and status text.

## Primary navigation

Web desktop: Events, Discover when enabled, Communities, Messages, and Profile; prominent Create event. Mobile: lightweight bottom navigation for the same core destinations, with no horizontal overflow. A guest arriving through an invite should not be forced through account navigation.

Settings and operator administration are separate from the guest experience. The current acting identity must be visible whenever an action posts as an organization.

## Screen contracts

| Screen/route family | Essential behavior |
|---|---|
| Landing / | Explain the product, show an original example, create-event CTA, self-hosting/source links. No fake testimonials or counters. |
| /events | Upcoming, hosting, invited and past; clear empty state; filters with URL state and pagination. |
| /create and /events/:id/edit | Live invitation preview; title, design, date/location; progressive advanced settings; draft/autosave status; explicit Publish. |
| /e/:slug | Event artwork, title, host identity, localized time, permitted location, description and primary RSVP/ticket action. Details never flash before auth resolution. |
| RSVP flow | Clear Going/Maybe/Declined; verification inline; plus-one editor; questionnaire; final status distinguishes approval, waitlist, hold, and confirmed. |
| Event host console | Overview, guest list, communications, design/settings, media, ticketing when enabled. Mobile guest rows become readable cards. |
| Invitation composer | Recipient source/import preview, deduplication, permissions/consent warning, message preview, count and cost estimate where relevant. |
| Guest management | Search, filters, stable count definitions, pending/approved/waitlisted status, scoped actions, export confirmation. |
| Scheduling poll | Options in attendee timezone with event timezone disclosed; accessible vote controls; finalization confirmation. |
| Album | Responsive grid, alt-text/captions, upload progress, quarantine status, detail view, download and report. Preserve original aspect ratio without layout jump. |
| Checkout | Tier, quantity, attendee information, itemized fees/tax, total and currency before consent; hold timer based on server time; recovery path. |
| Ticket wallet | Event, ticket type, one credential per attendee, payment/admission status, receipt and support. Never expose QR in public preview. |
| /checkin/:eventId | Large scanner, name lookup fallback, unmistakable success/already-used/invalid states, limited staff fields, reconnect warning. |
| /organizations/:slug | Public identity, upcoming/past eligible events and follow action; private owner controls separate. |
| /communities/:slug | Membership/privacy state, announcements, posts, rooms, events and member list per policy. |
| /discover | Manual city, dates, categories, search and Interested. Empty results are honest, not invented events. |
| /messages | Requests separate from accepted conversations; mute/block/report; sender and identity clear. |
| /cards/:slug | Read-only recipient view; contribution tokens open a restricted editor, not owner access. |
| /plans/:id | Participants, date/time/location, collaborative revision history and leave action. |
| /settings | Profile, privacy, sessions, notifications, calendars, blocks, export and deletion. |
| /admin | Provider health, queues, moderation, limits, audit and maintenance; no unrestricted content surveillance. |

Route strings are product contracts that may be adjusted once in an architecture decision; stable sharing URLs need permanent redirects if changed later.

## Interaction requirements

Every asynchronous screen needs loading, empty, validation-error, permission-denied, network-failure, and successful states. Show expired links, full capacity, pending approval, removed access, bounced invitations, provider-not-configured, expired checkout, and unknown payment state explicitly. Do not convert a timeout into a success toast.

Prefer inline validation after meaningful interaction, plus a focused error summary on submit. Preserve valid form input after errors. Autosave must expose saving/saved/failed and conflict recovery. Use optimistic UI only for reversible actions whose rollback is safe; seat allocation, payment, and admission require server confirmation.

Destructive actions describe consequences. Canceling a ticketed event shows refund implications; changing privacy shows audience effects; sending a broadcast shows recipient count and cost. Disable repeated submission while a command is pending, but still enforce idempotency server-side.

The mobile invite primary action remains reachable without covering content or safe-area insets. Long titles, Unicode names, descriptions, URLs, and translated labels must wrap. No fixed-height card that clips essential text. Avoid modal stacking and keyboard traps.

## Theme and artwork system

P1 provides at least 12 original usable themes with complete fallback covers. P3 expands to at least 24, spanning minimal, playful, formal, outdoors, dinner, music, and celebration moods. Search/tag filtering is data-driven. A theme is a validated token/asset configuration, not executable HTML or arbitrary CSS from a user.

Custom uploads support focal-point selection and preview. Animated GIFs must respect reduced motion; use a static poster frame until the user permits motion. Visual effects cannot intercept pointer events or meaningfully slow RSVP interaction. Save design presets without copying a prior guest list or private venue unintentionally.

## Accessibility and localization

Target WCAG 2.2 AA through automated and manual testing. Labels, names, error messages, keyboard order, focus restoration, contrast, zoom, and screen-reader announcements are mandatory. No color-only attendance or payment state. Test at 200% and 400% zoom and with motion reduction.

Use locale-aware dates, numbers and currency. Persist IANA timezones; display the event timezone and attendee-local time when different. Date TBD is a real state, not a fake date. Birthday is optional and hidden by default; avoid collecting a birth year unless a feature genuinely requires it. English ships first; externalize strings and verify layouts with long-text pseudo-localization.

## Visual review and evidence

Capture actual rendered screenshots at 360x800, 390x844, 768x1024, and 1440x1000. Review public invitation, editor, RSVP states, guest list, album, checkout/check-in, community and settings across appropriate phases. Include dark mode, long content, error states and reduced motion.

Use browser automation for repeatability, then inspect images visually. A screenshot file's existence is not visual approval. Keep representative snapshots in review artifacts, not every transient screenshot in the repository. Owner review of the first invitation/editor/RSVP slice is the design gate before expanding dozens of screens.
