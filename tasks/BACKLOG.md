# Build task index

All tasks are planned. Test commands are an implementation contract, not scripts already delivered. See backlog.json for dependencies, acceptance and evidence.

| Task | Scope | Requirements | Dependencies |
|---|---|---|---|
| P0-T01 | Reproducible local development / Version and dependency review / Persistent domain boundaries | FND-001, FND-002, FND-003 | None |
| P0-T02 | Real integration-test database / Continuous integration / Baseline threat model / Evidence-based task tracker | FND-004, FND-005, FND-006, FND-007 | P0-T01 |
| P0-T03 | Original identity and licensed assets / Design system foundation / Fixture and clock control | FND-008, FND-009, FND-010 | P0-T02 |
| P0-GATE | P0 independent acceptance gate | Phase acceptance | P0-T01, P0-T02, P0-T03 |
| P1-T01 | Email code authentication / Low-friction guest RSVP / Optional account claim | AUTH-001, AUTH-002, AUTH-003 | P0-GATE |
| P1-T02 | Session management / Profile editing / Notification preferences | AUTH-004, AUTH-005, AUTH-006 | P1-T01 |
| P1-T03 | Block and unblock / Data export and deletion / Account recovery / Accessibility and display settings | AUTH-007, AUTH-008, AUTH-009, AUTH-010 | P1-T02 |
| P1-T04 | Create and save draft / Title and description / Date and time | EVT-001, EVT-002, EVT-003 | P1-T03 |
| P1-T05 | Physical and online location / Event cover / Basic themes | EVT-004, EVT-005, EVT-006 | P1-T04 |
| P1-T06 | Publish validation / Public, unlisted, and invite-only modes / Edit published event | EVT-007, EVT-008, EVT-009 | P1-T05 |
| P1-T07 | Clone event / Cohost management / Host identity | EVT-010, EVT-011, EVT-012 | P1-T06 |
| P1-T08 | Cancel event / Delete and archive / Dashboard and history | EVT-013, EVT-014, EVT-015 | P1-T07 |
| P1-T09 | External resources | EVT-016 | P1-T08 |
| P1-T10 | Shareable event links / Native share sheet and copy / Email invitations | INV-001, INV-002, INV-003 | P1-T09 |
| P1-T11 | Bulk guest import / Invitation tracking / Share QR code | INV-004, INV-005, INV-006 | P1-T10 |
| P1-T12 | Resend and revoke / Past-event reinvitation / Manual channel sharing | INV-007, INV-008, INV-009 | P1-T11 |
| P1-T13 | Recipient privacy | INV-010 | P1-T12 |
| P1-GATE | P1 independent acceptance gate | Phase acceptance | P1-T01, P1-T02, P1-T03, P1-T04, P1-T05, P1-T06, P1-T07, P1-T08, P1-T09, P1-T10, P1-T11, P1-T12, P1-T13, P0-GATE |
| P2-T01 | Password-protected viewing / Guest-list visibility / Anonymized guests | PRV-001, PRV-002, PRV-003 | P1-T09, P1-T13 |
| P2-T02 | Hide attendee counts / Venue disclosure levels / Guest invitation control | PRV-004, PRV-005, PRV-006 | P2-T01 |
| P2-T03 | Preview privacy / Immediate revocation / Host-specific opt-out | PRV-007, PRV-008, PRV-009 | P2-T02 |
| P2-T04 | Private settings previews | PRV-010 | P2-T03 |
| P2-T05 | Going, Maybe, and Declined / Guest list views / Plus-ones | RSV-001, RSV-002, RSV-003 | P2-T04 |
| P2-T06 | Disable Maybe or plus-ones / RSVP open and deadline / Capacity enforcement | RSV-004, RSV-005, RSV-006 | P2-T05 |
| P2-T07 | Guest approval / Bulk approval / Automatic waitlist | RSV-007, RSV-008, RSV-009 | P2-T06 |
| P2-T08 | Waitlist promotion / Manual promotion / Waitlist and approval together | RSV-010, RSV-011, RSV-012 | P2-T07 |
| P2-T09 | Party-size edits / Host-assisted RSVP / Remove participant | RSV-013, RSV-014, RSV-015 | P2-T08 |
| P2-T10 | Guest export / Manual check-in / Reconfirmation after reschedule | RSV-016, RSV-017, RSV-018 | P2-T09 |
| P2-T11 | RSVP questionnaire / Private answers / Question versioning | QST-001, QST-002, QST-003 | P2-T10 |
| P2-T12 | Response editing / Scheduling poll / Poll access and privacy | QST-004, QST-005, QST-006 | P2-T11 |
| P2-T13 | Finalize poll / Poll notifications | QST-007, QST-008 | P2-T12 |
| P2-T14 | Single-event calendar export / Private calendar subscription / Calendar privacy | CAL-001, CAL-002, CAL-003 | P2-T13 |
| P2-T15 | Calendar updates / Upcoming calendar view / Configurable automatic reminders | CAL-004, CAL-005, CAL-006 | P2-T14 |
| P2-T16 | Reminder rescheduling / Reminder deduplication | CAL-007, CAL-008 | P2-T15 |
| P2-GATE | P2 independent acceptance gate | Phase acceptance | P2-T01, P2-T02, P2-T03, P2-T04, P2-T05, P2-T06, P2-T07, P2-T08, P2-T09, P2-T10, P2-T11, P2-T12, P2-T13, P2-T14, P2-T15, P2-T16, P1-GATE |
| P3-T01 | Broadcast composer / Scheduled announcements / Send limits and budgets | MSG-001, MSG-002, MSG-003 | P2-T16 |
| P3-T02 | Broadcast activity entry / Event comments / Mentions | MSG-004, MSG-005, MSG-006 | P3-T01 |
| P3-T03 | Moderation controls / Notification inbox / Email delivery resilience | MSG-007, MSG-008, MSG-009 | P3-T02 |
| P3-T04 | Web push / Timeline controls / Post-event messaging | MSG-010, MSG-011, MSG-012 | P3-T03 |
| P3-T05 | Shared photo album / Secure upload pipeline / Metadata removal | MED-001, MED-002, MED-003 | P3-T04 |
| P3-T06 | Image processing / Per-photo access / Photo deletion | MED-004, MED-005, MED-006 | P3-T05 |
| P3-T07 | Single and album downloads / Optional album filter / Animated media safeguards | MED-007, MED-008, MED-009 | P3-T06 |
| P3-T08 | Storage quota reporting | MED-010 | P3-T07 |
| P3-T09 | Expanded theme library / Custom color and title type / Decorative effects | DSN-001, DSN-002, DSN-003 | P3-T08 |
| P3-T10 | Design preview / Reusable design presets / Community-made themes | DSN-004, DSN-005, DSN-006 | P3-T09 |
| P3-T11 | Theme export and import / Profile appearance | DSN-007, DSN-008 | P3-T10 |
| P3-GATE | P3 independent acceptance gate | Phase acceptance | P3-T01, P3-T02, P3-T03, P3-T04, P3-T05, P3-T06, P3-T07, P3-T08, P3-T09, P3-T10, P3-T11, P2-GATE |
| P4-T01 | Opt-in social discovery / Shared-event mutuals / Profile visit and counts | SOC-001, SOC-002, SOC-003 | P3-T04, P3-T11 |
| P4-T02 | Invite mutuals / Direct-message requests / Message history | SOC-004, SOC-005, SOC-006 | P4-T01 |
| P4-T03 | Blocking and reporting / Playful nudge / Social notification control | SOC-007, SOC-008, SOC-009 | P4-T02 |
| P4-T04 | Safe conversation previews | SOC-010 | P4-T03 |
| P4-T05 | Organization profiles / Organization membership / Identity switching | ORG-001, ORG-002, ORG-003 | P1-T09, P2-T04 |
| P4-T06 | Organization event management / Attach an existing event / Remove administrator | ORG-004, ORG-005, ORG-006 | P4-T05 |
| P4-T07 | Ownership continuity / Organization closure | ORG-007, ORG-008 | P4-T06 |
| P4-T08 | Create public or private community / Join and invite / Community roles | COM-001, COM-002, COM-003 | P4-T07, P3-T04, P3-T08 |
| P4-T09 | Member directory / Posts and announcements / Replies and reactions | COM-004, COM-005, COM-006 | P4-T08 |
| P4-T10 | Topic rooms / Room conversations / Community media | COM-007, COM-008, COM-009 | P4-T09 |
| P4-T11 | Linked events / Membership removal / Community notifications | COM-010, COM-011, COM-012 | P4-T10 |
| P4-T12 | Public event directory / Location and date filters / Search | EXP-001, EXP-002, EXP-003 | P4-T11, P4-T07 |
| P4-T13 | Interested state / Organizer following / Featuring workflow | EXP-004, EXP-005, EXP-006 | P4-T12 |
| P4-T14 | Public metadata / Spam-resistant discovery | EXP-007, EXP-008 | P4-T13 |
| P4-GATE | P4 independent acceptance gate | Phase acceptance | P4-T01, P4-T02, P4-T03, P4-T04, P4-T05, P4-T06, P4-T07, P4-T08, P4-T09, P4-T10, P4-T11, P4-T12, P4-T13, P4-T14, P3-GATE |
| P5-T01 | Payment capability, account mode and eligibility | PAY-001, PAY-002, PAY-003, PAY-013 | P2-T10, P2-T04, P3-T08 |
| P5-T02 | Ticket tiers and authoritative capacity | TKT-001, TKT-002 | P5-T01 |
| P5-T03 | Immutable quotes and inventory reservations | PAY-005, TKT-003 | P5-T02 |
| P5-T04 | Discount rules and atomic redemption | TKT-004, TKT-005 | P5-T03 |
| P5-T05 | Hosted checkout and verified payment events | PAY-004, PAY-007 | P5-T04 |
| P5-T06 | Free/paid fulfillment and per-attendee ticket wallet | TKT-006, TKT-009, TKT-010 | P5-T05 |
| P5-T07 | Approval and ticket waitlist offers | TKT-007, TKT-012 | P5-T06 |
| P5-T08 | Optional authorization/capture lifecycle | TKT-008 | P5-T07 |
| P5-T09 | Reconciliation, refunds and cancellation compensation | PAY-008, PAY-009, PAY-010 | P5-T07 |
| P5-T10 | Contributions, financial reporting and live activation controls | PAY-006, PAY-011, PAY-012, PAY-014 | P5-T09 |
| P5-T11 | Ticket editing boundaries, receipts and refund visibility | TKT-011, TKT-019 | P5-T10 |
| P5-T12 | Scanner, atomic admission and manual lookup | TKT-013, TKT-014, TKT-015 | P5-T11 |
| P5-T13 | Staff-only access, audit and partial-party arrival | TKT-016, TKT-017, TKT-018 | P5-T12 |
| P5-GATE | P5 independent acceptance gate | Phase acceptance | P5-T01, P5-T02, P5-T03, P5-T04, P5-T05, P5-T06, P5-T07, P5-T08, P5-T09, P5-T10, P5-T11, P5-T12, P5-T13, P4-GATE |
| P6-T01 | Card creation / Card share and viewing / Co-signing | CRD-001, CRD-002, CRD-003 | P3-T11, P3-T08 |
| P6-T02 | Card moderation / Card edits and deletion / Card history and export | CRD-004, CRD-005, CRD-006 | P6-T01 |
| P6-T03 | Lightweight group plan / Shared plan editing / Plan invitations and leaving | PLN-001, PLN-002, PLN-003 | P2-T16, P4-T04 |
| P6-T04 | Group reminders / Recurring event series / Occurrence edits | PLN-004, PLN-005, PLN-006 | P6-T03 |
| P6-T05 | Annual personal recap / Shareable recap cards | PLN-007, PLN-008 | P6-T04 |
| P6-T06 | Privacy-safe pre-RSVP preview | EXT-001 | P4-T04, P4-T14 |
| P6-T07 | Optional mutual interest / Interest experiment safeguards | EXT-002, EXT-003 | P6-T06 |
| P6-T08 | Shared supplies list | EXT-004 | P6-T07 |
| P6-T09 | Partner group order adapter | EXT-005 | P6-T08 |
| P6-T10 | Customization without paywall / Optional managed-hosting entitlements | EXT-006, EXT-007 | P6-T08 |
| P6-T11 | Phone verification and login / Contact identity changes | AUX-001, AUX-002 | P1-T03 |
| P6-T12 | Optional social sign-in | AUX-003 | P1-T03 |
| P6-T13 | Stronger privileged authentication | AUX-004 | P1-T03 |
| P6-T14 | Private birthday and activity fields / Saved guest groups / Configurable RSVP appearance | AUX-005, AUX-006, AUX-007 | P1-T03 |
| P6-T15 | SMS transport adapter | INT-001 | P3-T04, P1-T03 |
| P6-T16 | WhatsApp business adapter | INT-002 | P3-T04, P1-T03 |
| P6-T17 | Provider-independent notifications | INT-003 | P3-T04, P1-T03 |
| P6-T18 | Import and export portability | INT-004 | P3-T04, P1-T03 |
| P6-T19 | Outbound webhooks / Programmatic API credentials | INT-005, INT-006 | P3-T04, P1-T03 |
| P6-GATE | P6 independent acceptance gate | Phase acceptance | P6-T01, P6-T02, P6-T03, P6-T04, P6-T05, P6-T06, P6-T07, P6-T08, P6-T09, P6-T10, P6-T11, P6-T12, P6-T13, P6-T14, P6-T15, P6-T16, P6-T17, P6-T18, P6-T19, P5-GATE |
| P7-T01 | Permissions regression suite / Reporting workflow / Moderation console | ADM-001, ADM-002, ADM-003 | P2-T04, P4-T11, P4-T04 |
| P7-T02 | Abuse rate limits / Privacy disclosures / Retention and erasure | ADM-004, ADM-005, ADM-006 | P7-T01 |
| P7-T03 | Privileged action audit / Provider budget dashboard / Accessibility release audit | ADM-007, ADM-008, ADM-009 | P7-T02 |
| P7-T04 | Security review gate | ADM-010 | P7-T03 |
| P7-T05 | Production Docker deployment / Storage backends | OPS-001, OPS-002 | P7-T04, P5-T13 |
| P7-T06 | Backup and restore / Migration safety / Recovery and rollback | OPS-003, OPS-004, OPS-005 | P7-T05 |
| P7-T07 | Observability / Fresh install and upgrade docs | OPS-006, OPS-007 | P7-T06 |
| P7-T08 | Supply-chain controls / Capacity and performance tests | OPS-008, OPS-009 | P7-T07 |
| P7-T09 | Release artifacts | OPS-010 | P7-T08 |
| P7-GATE | P7 independent acceptance gate | Phase acceptance | P7-T01, P7-T02, P7-T03, P7-T04, P7-T05, P7-T06, P7-T07, P7-T08, P7-T09, P6-GATE |
| P8-T01 | Shared domain API / Native authentication | NAT-001, NAT-002 | P2-T16, P4-T11, P3-T11, P5-T13 |
| P8-T02 | Core native journeys | NAT-003 | P8-T01 |
| P8-T03 | Native push notifications | NAT-004 | P8-T02 |
| P8-T04 | Selective contacts / Camera and QR / Native media sharing | NAT-005, NAT-006, NAT-007 | P8-T03 |
| P8-T05 | App appearance / Communities and social parity | NAT-008, NAT-009 | P8-T04 |
| P8-T06 | Device testing and store readiness | NAT-010 | P8-T05 |
| P8-GATE | P8 independent acceptance gate | Phase acceptance | P8-T01, P8-T02, P8-T03, P8-T04, P8-T05, P8-T06, P7-GATE |
