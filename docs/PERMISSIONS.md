# Permissions and privacy contract

Authorization is a domain-service concern evaluated on every read and write, including background work. Frontend hiding is not access control. Deny by default. Use a concrete actor, action, resource, and current context.

## Event visibility is three separate questions

**Discovery:** Can this event appear in search or on a profile? Default no; only explicitly public events qualify.

**Viewing:** Can this actor open the invitation? Public, unlisted-link, or invitation-only rules apply. A password is an additional gate, not identity.

**Admission:** Can this actor receive a seat and detailed venue? Verification, approval, capacity, payment, and removal rules apply independently.

An unlisted event can be forwarded by anyone holding its link. The editor must explain that fact. Invite-only events bind a direct invitation to a verified intended recipient, or an explicitly allowed invitation policy. Copying that token to another email must not let the recipient impersonate the invitee.

## Role matrix

Legend: Yes means within the current event and policy. Conditional means a specific capability or visibility setting is required. No means deny even if a UI route is guessed.

| Action/data | Anonymous/link viewer | Verified guest, pending/waitlisted | Admitted guest | Cohost | Event owner | Check-in staff |
|---|---|---|---|---|---|---|
| Permitted invitation preview | Conditional | Yes | Yes | Yes | Yes | Minimal staff context |
| Exact private venue | No | No by default | Conditional | Yes | Yes | Yes for assigned event |
| Public-facing guest names/count | Conditional | Conditional | Conditional | Yes | Yes | Minimum needed for check-in |
| Contact addresses/phones | No | Own only | Own only | Only guest-management capability | Yes, with reason/purpose | No |
| RSVP questionnaire answers | No | Own only | Own only | Explicit questionnaire capability | Yes | No |
| Change own RSVP | No | Yes | Yes | Own; assist by capability | Own; assist with audit | No |
| Publish/edit event | No | No | No | Explicit event-edit capability | Yes | No |
| Grant roles/transfer owner | No | No | No | No by default | Yes with reauthentication | No |
| Export guest data | No | No | No | Explicit export capability | Yes with audit | No |
| Broadcast to guests | No | No | No | Explicit communication capability | Yes | No |
| Refund/view financial data | Own receipt only after verification | Own receipt only | Own receipt only | Separate finance capability | Conditional finance authorization | No |
| Check in another guest | No | No | No | Explicit check-in capability | Yes | Yes |
| Private album/discussion | No by default | No by default | Conditional participation policy | Yes | Yes | No |
| Manage photos/comments | No | Own if allowed | Own if allowed | Separate moderation capability | Yes | No |

Cohost is a bundle of declared capabilities, not a permanent superuser. Default bundle may include event editing, guest management, messaging, and check-in; finance, exporting sensitive answers, role grants, and ownership transfer require separate decisions. Show the effective access before a role invitation is accepted.

A ticket buyer has a durable order/receipt access relationship separate from event admission. Refund or removal can revoke admission while preserving lawful access to their own purchase history. A host may not use an RSVP assistance endpoint to create a fake paid ticket.

## Organizations and communities

Personal spaces and organization spaces isolate resources. An organization administrator can manage its own organization identity and delegated events, never a different space by changing an ID. The event's ownership determines authority, not the URL namespace or the currently selected frontend profile.

A community has owner/admin/moderator/member roles. Read permissions depend on public/private status and membership. Posting, rooms, inviting members, adding events, and announcements are separately configurable. Community admins do not gain automatic event-finance, private RSVP-answer, or exact-venue access for linked events they do not own.

A public community containing a private event may show only a permitted teaser or no entry. Joining the community does not bypass event invitation/approval. Shared-event connections do not expose private event titles to someone without access.

Operator moderation tools require explicit purpose and audit. Support access is time-bound and minimized. Do not offer an unrestricted, unaudited impersonate-any-user button. Infrastructure owners technically control the database; describe application safeguards honestly without promising protection from the machine's administrator.

## Revocation and precedence

Evaluate suspension, deleted state, event removal, blocking, token revocation, role scope, and then resource policy. An allow rule cannot silently override a higher-priority safety denial.

A block stops new direct messages, nudges, invitations from the blocked actor, and new social-connection suggestions. It does not necessarily make a genuinely public event or already-public post invisible to every unauthenticated visitor. Explain that boundary. An event removal revokes event-participant capabilities for that principal. Do not leak a block reason to the blocked person.

Password changes invalidate password-view grants. Rotating share links revokes the prior link grant, not necessarily already authenticated approved attendance; the owner chooses and sees whether participants are also revoked. Removing staff invalidates staff sessions or permissions immediately on the next server operation.

Re-check membership for every private media authorization, archive export, calendar request, notification render/send, search result, and websocket/poll subscription. Short-lived signed URLs can remain valid until expiry; default maximum is 60 seconds for private downloads. Use authenticated streaming where immediate revocation is required. Downloaded files cannot be remotely recalled.

## Tokens and sessions

Separate purposes: invitation, RSVP management, password view, calendar subscription, role acceptance, ticket credential, and card contribution. Random tokens must have adequate entropy, be stored hashed when used as bearer secrets, have expiration/revocation, and never grant an unrelated capability.

Do not put email addresses, venue data, or contact details into QR payloads. Strip sensitive query tokens from logs/referrers. Avoid executing state-changing actions on GET. A preview crawler opening an invitation must never consume the invitation or change an RSVP.

Cookies use secure transport, HttpOnly and appropriate SameSite settings. Cross-site callbacks and native clients use supported library flows with CSRF/state/PKCE protections where applicable. Any internal guest auth identity is still restricted by event-scoped capability checks.

## Required privacy fixtures

Seed two unrelated organizations, two private events, a public event, a removed guest, pending guest, waitlisted guest, admitted guest, cohost, finance delegate, door volunteer, and moderator. Insert unmistakable fake marker strings into each private field. Tests must prove those markers do not appear in unauthorized HTML, JSON, server-component payloads, Open Graph images, email previews, feeds, media responses, caches, logs, or exports.

Test changing privacy after content was public. Purge managed caches and search documents, but disclose that previously public information or third-party caches cannot be guaranteed erased.
