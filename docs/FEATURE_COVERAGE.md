# Feature-family coverage and deliberate differences

This is a scope mapping from the preceding conversation, not a new exhaustive claim about Partiful's current product. Requirement identifiers point to `FEATURES.md`. All 255 requirements are planned, not delivered.

| Earlier inventory family | Requirements | Delivery and treatment |
|---|---|---|
| 1. Event creation and design | EVT, DSN, AUX | Title, fonts, description, date/time/TBD, end time, venue, links, covers/GIFs, original template library, effects, drafts, previews, clone, cohosts, host identity, cancel/archive. |
| 2. Invitations and sharing | INV, INT, NAT | Shareable link, direct email, CSV import, past audiences, QR sharing, native share sheet, delivery status, deadline, optional SMS and permissioned contacts. Shared links are not authenticated identity. |
| 3. RSVP and guest list | RSV, PRV, TKT | Going/Maybe/Declined, plus-ones and names, disable Maybe, approval, deadlines, waitlist, counts, remove, export, manual assistance, check-in and undo. |
| 4. Questions and polls | QST | Typed required/optional questions, private answers/export, proposed times, availability votes, explicit poll finalization. Informal reaction polls also work through MSG. |
| 5. Messaging and reminders | MSG, CAL, INT, SOC | Audience broadcasts, images, scheduled sends, delivery states, automatic reminders, cancellation/change notices, mutes, host contact and direct-message requests. |
| 6. Activity and media | MSG, MED | Comments, replies, mentions, emoji/GIF links, activity visibility, albums, uploads, originals, filters, individual/bulk download, moderation and upload controls. |
| 7. Privacy and access | PRV, AUTH, ADM | Unlisted/public/invite-only, password, hidden/anonymized guests, count/timestamp controls, exact-venue policy, block/remove, invite permissions, safe previews. |
| 8. Ticketing and contributions | PAY, TKT | Free/paid tiers, quantities, sales windows, hidden tiers, discounts, payment account configuration, checkout, receipts, refunds, revenue, tax/fee display, QR wallet and staff check-in. External contribution links remain unverified. |
| 9. Public discovery | EXP, ORG | Public opt-in, local/category/date search, manual city selection, Interested, organizer follow, editorial featuring, safe public media and search metadata. |
| 10. Social graph and messaging | SOC, EXT | Consent-aware shared-event connections, profiles, message requests, limits, reactions and playful nudges. Romantic-interest experiment is opt-in and disabled by default. |
| 11. Communities | COM | Persistent public/private groups, members, admins, posts, announcements, rooms, replies, reactions, media, events, permissions and moderation. |
| 12. Organizations and cohosts | ORG, EVT, PRV | Organizer identity, profile links/logo, event history, identity switching, invitations to roles, ownership transfer, organization and event role separation. |
| 13. Cards | CRD | Original designs, custom messages/media, co-signing, contributor controls, sharing, no recipient installation, revisions and deletion. |
| 14. Calendars and lightweight plans | CAL, PLN | Upcoming/past/hosting views, individual ICS, revocable feeds, group plans, collaborative edits and reminders. Recurrence is an added capability. |
| 15. Profile/account/settings/safety | AUTH, AUX, ADM, NAT | Name/avatar/bio/birthday visibility, links, sessions, account deletion, notification preferences, contacts permissions, blocks/reports, reduce motion. Optional verified phone, OAuth and passkeys. |
| 16. Premium customization and Peek | DSN, AUX, EXT, NAT | Themes, avatars, profile styling and supported native appearance remain open-source features. Pre-RSVP preview respects the same host permissions for everyone. No paid privacy bypass. |
| 17. Small behaviors and recap | EVT, INV, RSV, MSG, PLN, AUX, NAT | Licensed community templates, saved contact labels on-device, decline notes, preserved existing plus-ones, schedule-change reconfirmation, repeat invitations, annual recap and share cards. |
| 18. Group Order | EXT | Shared supplies/checklist and links are implementable without a partner. Unified grocery checkout/delivery is provider-dependent, not simulated as a completed order. |
| 19. Limitations and partial behavior | All modules; decisions below | Do not copy commercial quotas or artificial restrictions automatically. Specify consistent product semantics and record intentional changes. |

## Small controls that must not disappear into broad labels

The detailed requirements include separate invitation-sharing and admission QR codes; event and personal timezone display; RSVP close/reopen; plus-one names; RSVP-button appearance; timestamp suppression; pending/declined guest privacy; photo-original versus filtered downloads; event-by-event mute; shared-link rotation; cohost and check-in-staff invitation expiry; public event Interested state; post-event conversation; contact nickname display on the user's device; custom host display identity; external playlist/registry links; drafts and preview; account data export; safe card sharing; missing-provider UI; and cancellation notification/refund status.

A screen or control named in this paragraph is not complete until its mapped module acceptance criteria and tests pass. Add a missing specific requirement rather than claiming a vague parent feature covers an unimplemented behavior.

## Intentional product differences

| Topic | Cool Events decision |
|---|---|
| Monetization | Self-hosted features are not subscription-gated. Optional managed hosting economics are outside this build program. |
| Feature quotas | Operator-configurable anti-abuse/storage/delivery limits, visibly explained. Do not hard-code another product's 10-message or monthly-preview business rules. |
| Phone requirement | Email-first access; optional verified phone capabilities. Viewing an eligible invitation never requires a phone number. |
| Guest identity | Scoped verified guest access without a public profile. Do not market an internally provisioned auth identity as no data collection. |
| Waitlist priority | FIFO from eligibility. Leaving and rejoining resets position. Whole-party strict FIFO can leave seats temporarily empty; the UI explains this. |
| Poll results | Availability does not imply attendance unless the guest explicitly opted into conversion. |
| Ticket QR | One credential per attendee ticket, grouped in an order wallet. This supports arrivals at different times. |
| Payment approval | Approve, then invite to pay by default. Authorization/capture is optional only when a provider supports it safely. |
| Staff permissions | Door staff get check-in only, not full cohost access. |
| Recurring events | Explicit series and exceptions, with bounded generation. Cloning remains available. |
| Reminders | Configurable schedule with deduplication and cancellation on changes, rather than one fixed global schedule. |
| Removed/blocked users | Do not promise erasure of downloaded content or perfect resistance to a new identity. Enforce revocation on every managed surface. |
| Cancel/delete | Cancellation preserves necessary audit/payment records; deletion follows a retention process. No misleading undo after irreversible financial actions. |
| Group plans | Collaborative editing with an accountable owner and audit log, not unowned data. |
| Native application icons | Only documented platform-supported alternatives. A web browser cannot silently change a native application's icon. |
| iMessage/WhatsApp | OS sharing is distinct from an approved business messaging integration. No private iMessage automation or unofficial account control. |

## External and platform boundaries

Maintain `implemented`, `tested_in_sandbox`, `verified_live`, `blocked_external`, and `not_supported` as integration evidence, not interchangeable completion labels. An adapter can pass contract tests while real delivery remains unverified.

No first-party Partiful API or proprietary partner access is assumed. Do not import another product's invitation recipients or private content. User-authorized CSV imports must be validated, permissioned, and consent-aware.
