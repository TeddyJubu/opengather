# P0 investigation 1: fork versus build

Date of inspection: 2026-11-01 / 2026-11-02 (local). Scope: DECISIONS.md "Bounded P0 investigations" item 1; PRD.md section 10; SOURCES.md S13-S15. Gathio was added as an optional fourth candidate.

Method: GitHub REST API via `gh api` (repo metadata, commits, contributors, releases, published repository security advisories, open issue/PR search), then `git clone --depth 1` of each default branch into a temp directory. I only read the cloned files. I did not install, build or run anything from them, so **no candidate's test suite was executed**. Test counts below are file counts, not passing results. All cloned repos were treated as untrusted data. Hi.Events ships its own `CLAUDE.md`, `AGENTS.md` and `.cursorrules`, and none of them were followed.

Environment note: `gh` failed TLS verification inside the Bash sandbox (`x509: OSStatus -26276`), so the GitHub API and clone commands ran outside the sandbox. They were read-only.

## Sources inspected (exact revisions)

| Candidate | Repo | Branch | Commit inspected | Commit date |
|---|---|---|---|---|
| Convite (S13) | https://github.com/nicolenohemi/convite | main | `2890598c7923a995213dac1f4cb1b67624c79dc5` | 2026-03-24 |
| Cactoide (S14) | https://github.com/polaroi8d/cactoide | main | `7a07d7439ff87eb5dfa9c8ad3787646c764693f3` | 2026-08-20 |
| Hi.Events (S15) | https://github.com/HiEventsDev/Hi.Events | develop | `1def73afe7b003dbae9d9fcc983b19f9f9203897` | 2026-10-29 |
| Gathio (extra) | https://github.com/lowercasename/gathio | main | `178cb5dcc438ecb5fddfe57866914ad4c98628a4` | 2026-09-30 |

The SHAs returned by the API for the branch head matched the cloned HEAD in each case.

## Comparison table

| | Convite | Cactoide | Hi.Events | Gathio |
|---|---|---|---|---|
| License (file text) | 17-line AGPL notice only, "version 3 ... or any later version" (AGPL-3.0-or-later); full license text is not included; GitHub reports NOASSERTION | Full AGPL-3.0 text (661 lines) | AGPL-3.0 plus a Section 7(b) requirement to keep a visible "Powered by Hi.Events" footer linking to hi.events in all pages and emails; `backend/ee/` and `frontend/src/ee/` are under a proprietary "Hi.Events Enterprise Licence" (licence-key gated); CLA grants Hi.Event Ltd. AGPL and commercial relicensing | GPL-3.0 (full text, 674 lines) |
| Stack | Next.js 14.2.35, React 18, Prisma 5, **SQLite** | SvelteKit 2 / Svelte 5, Drizzle 0.44, PostgreSQL (`postgres` driver), pino | **PHP 8.3 / Laravel 13** backend, React + Mantine + Vite frontend, PostgreSQL, Stripe, JWT/Sanctum, `laravel/ai` dependency | Express + Handlebars, **MongoDB/Mongoose**, i18next, ActivityPub federation |
| Job queue / outbox | None | None | Laravel queues (`.env.example` `QUEUE_CONNECTION=sync`); no "outbox" found by grep in `backend/app` | `node-schedule` only; none found |
| Auth / identity | Per-event `editToken` for the host; guests anonymous | No accounts. A random `cactoideUserId` cookie (400-day max age) is the only credential | User accounts (JWT/Sanctum), 2FA (google2fa), SSO in proprietary `ee/` | Per-event `editToken`; per-attendee `removalPassword`; MagicLink model |
| Size | ~1,150 lines of TS/TSX in `src/` | ~45 source files | Large (187 migrations, 534 backend test files) | Medium |
| Tests | 0 test files, no CI | 0 test files. CI (`test.yml`) runs lint + build only | 534 PHPUnit files (Unit + Feature, CI against Postgres 15), 203 Playwright-style e2e spec files, 0 frontend unit tests. **Not executed by me.** | 7 Cypress e2e specs + 1 unit test. CI runs lint, build, Cypress |
| Last commit | 2026-03-24 (initial release) | 2026-08-20 | 2026-10-29 | 2026-09-30 |
| Commits, last 90 days (since 2026-08-03) | 0 | 3 | 110 | 34 |
| Contributors (API, incl. anon) / approx. total commits | 1 / 2 | 5 / 143 | 57 / 1,092 | 45 / 631 |
| Open issues / open PRs | 0 / 0 | 6 / 0 | 132 / 27 | 31 / 7 |
| Releases (latest) | none | 1.0.0 (2025-11-10) | v2.0.0 (2026-10-23), v1.11.3-beta (2026-10-24) | v1.6.7 (2026-09-07) |
| Stars / forks | 0 / 0 | 396 / 25 | 4,111 / 746 | 467 / 65 |
| SECURITY.md | No | No | Yes (email + 48h response target) | No |
| Dependabot | No | No | Yes (composer + npm, weekly) | No |
| Published GHSA advisories | none listed | none listed | 3 high: SQL injection via `sort_by` (GHSA-2qcp-24fh-fx6p, 2026-03-28); hidden-ticket purchase via checkout manipulation (GHSA-2h54-cprv-vj74, 2026-07-13); stored XSS via event title (GHSA-2ggx-79g6-2jmj, 2026-07-13) | none listed |
| RSVP / attendance model | `Rsvp.status` free-form string (unvalidated), `guestCount` | One `rsvps` row per seat; guests become synthetic rows ("Name's Guest #n"); no status, no waitlist | Ticketing, not RSVP: separate `AttendeeStatus` (ACTIVE/AWAITING_PAYMENT/CANCELLED), `OrderStatus`, `OrderPaymentStatus`, `OrderRefundStatus` (REFUND_PENDING/REFUNDED/...), check-in lists, waitlist, capacity assignments. No rsvp / plus-one / approval concepts found by grep | Attendees embedded in the event document: `status` string, `approved` boolean, `number` (party size) |
| Capacity concurrency | No capacity | Check-then-insert with no transaction or lock (race can overbook) | 122 grep hits for transactions/`lockForUpdate` (not individually audited) | Count computed in application code over the embedded array |
| Private venue separation | No. Public GET returns all RSVPs including email and phone, plus `hostEmail` | Location is a single column on `events` | Not assessed in depth | `approveRegistrations` hides the location until approval (gated in route code) |
| Time zones | `DateTime` only | `date` + `time` **without time zone** | dayjs; not assessed | Event `timezone` field (moment-timezone, windows-iana) |
| i18n | None | Custom JSON (en + it) | Lingui, about 20 locales | i18next, 5 locales (de, en, ja, nn, pt) |

## Spot-check evidence (source excerpts summarized)

- **Convite** `src/app/api/events/[slug]/route.ts`: GET strips only `editToken` and returns `rsvps` (with `email` and `phone`) and `hostEmail` to any caller. `src/app/api/events/[slug]/rsvp/route.ts`: POST writes `status` straight from the request body with no allow-list. That violates the Cool Events access and enforcement invariants outright.
- **Cactoide** `src/routes/event/[id]/+page.server.ts` (around lines 90-145): it reads the current RSVPs, checks `remainingSpots`, then calls `insert(rsvps)` as separate statements with no transaction. `src/lib/database/schema.ts`: `events.date`/`time` have no time zone, and there is a single `location` column. `src/hooks.server.ts`: the anonymous cookie is the only identity. The most recent merge is titled `feat/user-id-leak`, a fix for exposing this identifier.
- **Hi.Events** `backend/app/DomainObjects/Status/*.php`: order, payment and refund states are modeled as separate dimensions, which is conceptually close to Cool Events's money invariants. Licence: `LICENCE` lines 1-16 (attribution term and ee carve-out). `backend/ee/LICENCE` says the `ee` features (reserved seating, box office, enterprise SSO) need a paid licence for real events and forbids bypassing the key checks.
- **Gathio** `src/models/Event.ts`: `getApprovedAttendeeCount` counts `status === "attending"` attendees and, when approval is on, only `approved` ones, weighted by `number`. Intent and approval are partly separated, but everything lives in one Mongo document with no seat-allocation or payment dimension.

## Fit against Cool Events invariants

| Cool Events need | Convite | Cactoide | Hi.Events | Gathio |
|---|---|---|---|---|
| Next.js + PostgreSQL + Drizzle + TS stack | Partial (Next 14, but Prisma + SQLite) | Partial (Drizzle + Postgres, but SvelteKit) | No (PHP/Laravel) | No (Express + MongoDB) |
| Separate intent / approval / seats / payment / check-in | No | No | Payment, refund and check-in yes; social RSVP intent/approval no | Partial (intent + approval) |
| Scoped, revocable guest credentials | No | No (one global cookie) | Not for guests (account-centric) | Partial (per-attendee removal password, magic links) |
| Transactional seat allocation, FIFO waitlist | No | No (race) | Has a waitlist; not audited | No |
| Transactional outbox, durable worker | No | No | Queue present, no outbox found | No |
| Exact venue apart from coarse area, revealed only on confirmed admission | No (leaks PII) | No | Not assessed | Partial |
| IANA time zones, i18n | No | No | Yes (i18n) | Yes |
| License compatible with AGPL-3.0-only | Ambiguous: "or later" notice without full text; compatible in principle | Yes (AGPL-3.0, version suffix not stated in the file; the full text is v3) | AGPL core carries a mandatory branding footer (conflicts with an original product identity); `ee/` is proprietary; CLA asymmetry | GPL-3.0 code can be combined into an AGPL-3.0 work (GPL/AGPL v3 section 13), but the result must be distributed under AGPL terms with GPL notices kept |
| Maintenance / security posture | Single commit, abandoned | Low activity, 5 contributors, no security policy | Very active, has a security policy and dependabot, but 3 high advisories in 2026 | Active, no security policy |
| Out-of-scope dependencies | none | none | `laravel/ai` (generative AI is out of scope for Cool Events) | SendGrid/Mailgun adapters (optional) |

## Recommendation

**Build independently**, as DECISIONS.md already defaults. Do not fork any of these. No candidate demonstrably satisfies both the architecture/scope and the license needs:

1. **Convite**: a 2-commit, untested, SQLite prototype that leaks guest emails and phones through its public API. Nothing worth reusing.
2. **Cactoide**: the closest stack (Drizzle + Postgres, AGPL), but it is SvelteKit, has no tests, uses anonymous-cookie identity, stores time zone-less dates and has a racy capacity check. A fork would mean rewriting the domain model, identity, access, and every invariant. Little effort is saved.
3. **Hi.Events**: the most mature code (534 backend test files, active CI, security policy). It is a ticketing product in PHP/Laravel, though, with a different language and runtime from the target stack. Its AGPL Section 7(b) "Powered by Hi.Events" footer conflicts with Cool Events's original product identity unless a commercial licence is bought. Its `ee/` directories are proprietary and licence-key gated, which conflicts with "no paywalls on self-hosted features". It also has three high-severity advisories in 2026, including SQL injection and checkout manipulation. Study it, do not fork it.
4. **Gathio**: GPL-3.0, Express + MongoDB. Wrong data layer for transactional invariants. Its approval-gated location reveal and per-attendee removal credential are useful as design references only.

**Reuse of specific components:** none recommended. Nothing inspected is a self-contained component that fits the target stack better than a mature library would (Better Auth, pg-boss, Drizzle, Stripe SDK, Temporal or date-fns-tz for time zones, an i18n library). Hi.Events and Gathio are worth reading as **non-copied design references**: Hi.Events for its order/payment/refund state split and check-in lists, Gathio for approval-gated location. Write any such idea up as an original spec, not as code.

**Provenance and license cautions if anyone later wants to copy code:**
- Do not copy from Hi.Events. The Section 7(b) attribution term would attach to Cool Events's UI and emails, the CLA is asymmetric, and `ee/` code is not open source.
- Gathio (GPL-3.0) and Cactoide (AGPL-3.0) code is license-compatible with an AGPL-3.0 project. It would still need file-level provenance (repo URL + SHA), the original copyright notices, and a NOTICE entry. Neither fits the target architecture well enough to make that worthwhile.
- Convite's license file is a notice without the full AGPL text and says "or later". Treat it as AGPL-3.0-or-later. It is not worth reusing anyway.

## Gaps (not verified)

- No candidate's tests were run. Test counts are file counts only.
- An empty "published GHSA advisories" result covers only repository advisories published on GitHub. It does not mean no vulnerabilities exist. CVE/OSV databases and dependency audits were not checked.
- Hi.Events was not audited for venue privacy, guest auth, transactional seat locking (the 122 transaction/lock hits were counted, not reviewed), or whether queued jobs are durable.
- Contributor totals come from the contributors API (including anonymous contributors) and are approximate.
- No legal review. The license reading above is an engineering summary, not legal advice. The owner still decides the final license (AGPL-3.0-only is recommended, not decided).

---

Provenance: researched by a fresh-context subagent during P0-GATE (2026-11-02). The gate session re-checked the Hi.Events Section 7(b) footer clause, the `ee/` directories, the `laravel/ai` dependency, the Convite license text and all four commit SHAs against the clones.
