# Sources and verification boundaries

Research date: 2026-10-31. Links below support bounded platform facts and research decisions. The proposed product, acceptance thresholds, schema and roadmap are authored requirements, not claims that these sources prescribe the whole architecture.

Some search/open results were cached at different dates. In particular, version snapshots were inconsistent for a fast-changing dependency. No exact "latest version" is asserted here. P0 must verify current release compatibility and security advisories before locking versions.

## Technical references

| ID | Primary source | What was checked |
|---|---|---|
| S01 | [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | Verification with real checks; bounded exploration/planning; context management and independent review. |
| S02 | [Claude Code project memory](https://code.claude.com/docs/en/memory) | CLAUDE.md is persistent contextual guidance, not deterministic permission enforcement. Keep global instructions compact. |
| S03 | [Claude Code subagents](https://code.claude.com/docs/en/sub-agents) | Scoped delegation and separate context; actual availability/configuration must be checked in the user's installation. |
| S04 | [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting) | Official page retrieved with Firecrawl; Node/Docker operation, reverse proxy, private response caching and multi-instance considerations. |
| S05 | [Better Auth email OTP](https://better-auth.com/docs/plugins/email-otp) and [changelog](https://better-auth.com/changelog) | Supported email-code flow. The package's guest-scope design still needs a real implementation spike; it is not guaranteed by enabling one plugin. |
| S06 | [pg-boss repository](https://github.com/timgit/pg-boss) | PostgreSQL-backed Node job queue, retries and supported transaction integration. No inference of exactly-once external email/payment effects. |
| S07 | [Stripe Connect](https://docs.stripe.com/connect) | Multi-party/connected-account payment arrangements differ from a single merchant checkout. |
| S08 | [Stripe authorization and capture](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) | Holds expire and require capture within provider/payment-method constraints. |
| S09 | [Stripe availability](https://stripe.com/global) | Merchant country support must be checked for the actual legal entity before live activation. |
| S10 | [Stripe webhooks](https://docs.stripe.com/webhooks) | Signed event handling, retries/duplicates and lifecycle-driven processing. |
| S11 | [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Least privilege, deny by default, authorization on every request and protected resource, and regression tests. |
| S12 | [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Accessibility standard underlying the proposed AA target. Automated scans do not establish conformance by themselves. |
| S16 | [SPDX AGPL-3.0-only](https://spdx.org/licenses/AGPL-3.0-only.html) | License identifier and text reference. Proposed license is subject to owner review; no jurisdiction-specific legal advice. |
| S17 | [Expo development tools](https://docs.expo.dev/develop/tools/) | Native development/build tools are separate from a responsive browser preview. |

## Existing open-source products considered

This was README-level research, not a source-code/security audit or a comparative benchmark. Maintenance and licensing must be revisited before code reuse. None was cloned or modified during preparation of this package.

| ID | Project | Relevance and limit of evidence |
|---|---|---|
| S13 | [Convite](https://github.com/nicolenohemi/convite) | A small self-hosted invitation/RSVP implementation. Useful to inspect the minimum guest flow; its README does not establish suitability for the full scope. |
| S14 | [Cactoide](https://github.com/polaroi8d/cactoide) | Self-hosted social event functionality and a different framework/architecture. Inspect actual implementation, license and maintenance before considering a fork. |
| S15 | [Hi.Events](https://github.com/HiEventsDev/Hi.Events) | Broad ticketing product worth studying. Review code/community/enterprise boundaries and attribution terms before reuse; do not assume every advertised capability is in the open-source edition. |

## Representative Partiful feature verification

The previous conversational inventory is the starting brief. This package does not claim to have re-audited 291 help articles, tested every screen, or verified every regional experiment. The coverage matrix describes intended Cool Events scope.

| ID | Official source | Evidence scope |
|---|---|---|
| S18 | [Partiful Communities](https://help.partiful.com/en-us/articles/17678095-what-are-partiful-communities) | Full official article retrieved. Confirms persistent groups with posts, announcements, rooms, media, events, members and admin moderation; web and app access. |
| S19 | [Event settings](https://help.partiful.com/en-us/articles/15525301-what-features-are-available-to-change-in-my-event-settings) | Official search excerpt used for representative settings; not a complete interactive screen audit. |
| S20 | [Group Reminder](https://help.partiful.com/en-us/articles/15774034-what-is-group-reminder) | Official indexed help result confirms a separate lightweight-plan concept; rollout may vary. |
| S21 | [Crush](https://help.partiful.com/en-us/articles/15525480-how-does-crush-work) | Official indexed help result supports including mutual-interest functionality as an optional reference feature. Cool Events's safeguards are independent decisions. |
| S22 | [Approval and waitlists](https://help.partiful.com/en-us/articles/15525360-how-can-i-use-guest-approval-and-waitlist-at-the-same-time) | Official indexed help result supports treating approval and capacity as interacting concerns. |
| S23 | [Waitlist ordering](https://help.partiful.com/en-us/articles/15525364-how-does-the-waitlist-move-my-guests-off-of-the-list) | Official indexed help result describes first-RSVP ordering; Cool Events intentionally specifies eligibility-based FIFO. |
| S24 | [Partiful Plus](https://help.partiful.com/en-us/articles/17273780-what-is-partiful-plus) | Official indexed help result confirms premium/preview concepts. No commercial quota or subscription price is hard-coded into this specification. |
| S25 | [Ticketed guest approval](https://help.partiful.com/en-us/articles/17234427-how-do-i-set-up-guest-approval-for-a-ticketed-event) | Official indexed help result supports including the combined workflow; Cool Events chooses approve-then-pay as its default. |

## Research usage rules for implementation

Prefer official documentation for the exact installed version. Record source URL, access date, applicable version and actual test evidence for critical integrations. A current README, merged pull request, third-party tutorial, or successful mocked call does not prove a feature is supported in a released package.

Do not send secrets, private guest lists or proprietary source code to search services. Limit repeated documentation searches by recording settled findings in the decision log. Ask permission before adding paid tools, granting external access, publishing, or accepting service terms.
