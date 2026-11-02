# Runtime and dependency versions

Recorded 2026-10-31 for P0-T01 (FND-002); UI dependencies added 2026-11-01 for P0-T03 (FND-009), each the newest stable release at least 7 days old. `tests/dependencies.unit.test.ts` fails if a direct dependency is missing from this file, floats, or drifts from its manifest. Re-run the audit commands below when changing any version.

## Policy

- Exact versions only (`save-exact=true`); `pnpm-lock.yaml` is committed.
- `minimumReleaseAge: 10080` in `pnpm-workspace.yaml`: pnpm will not resolve a version published less than 7 days ago. This is why some packages sit one patch behind `latest` (for example nodemailer 10.2.1 instead of 10.3.1).
- No prerelease or beta packages without an ADR. None are used.
- Container images are pinned by tag **and** digest.
- Install scripts stay blocked (pnpm 10 default). esbuild's postinstall is skipped; its platform binary still installs as an optional dependency.

## Runtimes and services

| Component | Version | Notes |
|---|---|---|
| Node.js | 26.13.0 | Active LTS "Lithium" since 2026-10-28. Pinned in `.node-version` and `devEngines.runtime`; pnpm downloads it automatically for every `pnpm` script (`onFail: download`). `engines` requires ≥26.12.1, the latest security release. |
| pnpm | 10.28.0 | The installed toolchain. pnpm 12.16.1 is current; upgrade in a dedicated change after reviewing its configuration changes. |
| PostgreSQL | 18.6 | `postgres:18.6-alpine@sha256:10a5c69a83035ab5239f5620d708520e8b28f5aa1f2b20143e6024532edadfb5`. Chose the year-old 18.x line over a newer major for stability. |
| Mailpit | 1.32.0 | `axllent/mailpit:v1.32.0@sha256:0790692be935ea4420d085694f7985b1f692ca6a8771ab0e0bd8ba75ac180498`. Development only. v1.33.0 was published on the recording day and skipped. |
| Docker Engine / Compose (tested) | 29.4.0 / 5.1.2 | OrbStack on macOS (Darwin 27.2, arm64). |
| actionlint (test-only image) | 1.7.12 | `rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667`, used by `tests/ci-workflow.int.test.ts`. |
| OSV-Scanner (CI dependency review image) | 2.7.0 | `ghcr.io/google/osv-scanner:v2.7.0@sha256:4f3b7e2c64b9d38a5febc5a7e4a3dfef1d1362f726dea7a2ef4762b46469fcd0` (multi-arch), run by `scripts/osv-diff.mjs`. Published 2026-10-12; no advisories against the scanner. Apache-2.0. |
| GitHub Actions | checkout v7.0.1, setup-node v7.1.0, upload-artifact v7.0.2 | Pinned by commit SHA in `.github/workflows/ci.yml`. |

## Direct dependencies

| Package | Version | License | Used by | Why |
|---|---|---|---|---|
| `next` | 16.4.3 | MIT | web | App Router web framework |
| `react` | 19.3.1 | MIT | web | UI runtime |
| `react-dom` | 19.3.1 | MIT | web | UI runtime |
| `server-only` | 0.0.1 | MIT | web | Build fails if server modules enter a client bundle (FND-003) |
| `@radix-ui/react-slot` | 1.5.0 | MIT | web | `asChild` composition for the shadcn-style primitives (FND-009) |
| `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 | web | Self-hosted UI font (FND-009; docs/ASSETS.md) |
| `@fontsource-variable/fraunces` | 5.3.0 | OFL-1.1 | web | Self-hosted display font (FND-009; docs/ASSETS.md) |
| `tailwindcss` | 4.3.3 | MIT | web (dev) | Utility CSS over semantic tokens (FND-009). Build-time only; ships native `@tailwindcss/oxide` and `lightningcss` binaries as platform optional dependencies (MPL-2.0 for lightningcss). |
| `@tailwindcss/postcss` | 4.3.3 | MIT | web (dev) | Tailwind's PostCSS plugin used by the Next.js build |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | db | Query builder and migrator. 1.0 is still a release candidate. |
| `pg` | 8.23.1 | MIT | db (also root tests) | PostgreSQL driver |
| `pg-boss` | 12.38.0 | MIT | adapters | PostgreSQL-backed job queue (ADR-006) |
| `nodemailer` | 10.2.1 | MIT-0 | adapters | SMTP transport |
| `zod` | 4.6.7 | MIT | adapters | Environment validation |
| `drizzle-kit` | 0.31.11 | MIT | db (dev) | Generates reviewable SQL migrations |
| `better-auth` | 1.7.13 | MIT | adapters | Email-OTP identity, sessions and the per-network rate limiter (ADR-024, ADR-027), through its Drizzle adapter. Telemetry is disabled in configuration. 1.7.15 was 1 day old on 2026-11-02 and 1.7.14 sat on the 7-day line. 1.7.13 is past every published advisory, including GHSA-965c-763c-88jm and GHSA-r4xp-prcw-77qf (fixed in 1.7.7) and GHSA-qq9h-g4jm-xgf3, the email-OTP pre-account hijack (fixed in 1.6.22). The advisory history is long; re-check before each upgrade. Its optional `drizzle-kit` peer (used only by its schema CLI, never imported at runtime) is removed with a pnpm override (`better-auth>drizzle-kit: '-'` in `pnpm-workspace.yaml`); otherwise pnpm links the workspace dev copy into this production instance and `pnpm audit --prod` reports drizzle-kit's esbuild as shipped. |
| `sharp` | 0.35.5 | Apache-2.0 (bundles LGPL-3.0-or-later libvips) | adapters (worker only, lazily imported); root (dev, test fixtures) | AUTH-005 avatar sanitising in the worker (ADR-028): header-only metadata read, 40 MP pixel limit, EXIF orientation, re-encode to WebP with no metadata. Owner decision 2026-11-03 ("Use sharp (Recommended)"). Latest release, published 2026-09-27; OSV lists no advisory for 0.35.5 or for its prebuilt `@img/sharp-libvips-*` 1.3.4, and every published sharp advisory (GHSA-54xq-cgqr-rpm3, GHSA-gp95-ppv5-3jc5, GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w) is fixed at or below it (checked 2026-11-03 via api.osv.dev). Was already in the lockfile as Next.js's optional image optimiser, so no new package entered the tree; now it is required. Re-check advisories before each upgrade: they usually come from bundled codecs (libwebp, libheif, librsvg). |
| `typescript` | 6.0.3 | Apache-2.0 | dev | TypeScript 7.0.2 is newer, but `typescript-eslint` 8.72 supports only `<6.1.0`. Revisit when it adds 7.x. |
| `typescript-eslint` | 8.72.0 | MIT | dev | Type-aware lint |
| `eslint` | 10.13.0 | MIT | dev | Lint and import boundaries |
| `prettier` | 3.9.10 | MIT | dev | Formatting check (FND-005) |
| `@next/eslint-plugin-next` | 16.4.3 | MIT | dev | Next.js lint rules |
| `eslint-plugin-react-hooks` | 7.1.1 | MIT | dev | Hooks rules |
| `vitest` | 5.0.5 | MIT | dev | Unit and integration tests |
| `@playwright/test` | 1.64.1 | Apache-2.0 | dev | Browser end-to-end tests (Chromium 156) |
| `@axe-core/playwright` | 4.14.0 | MPL-2.0 | dev | Automated accessibility checks; not distributed with the app |
| `@types/node` | 26.6.5 | MIT | dev | Types |
| `@types/react` | 19.3.0 | MIT | dev | Types |
| `@types/react-dom` | 19.3.0 | MIT | dev | Types |
| `@types/pg` | 8.23.1 | MIT | dev | Types |
| `@types/nodemailer` | 8.0.2 | MIT | dev | Types |

## License inventory (production graph)

Source: `pnpm licenses list --prod --json` → `artifacts/p1-t02/licenses-prod.json` (regenerated 2026-11-03 for P1-T02; the previous count, from 2026-11-01, predated P1-T01's Better Auth). MIT 120, Apache-2.0 12, ISC 7, OFL-1.1 2 (the self-hosted fonts, docs/ASSETS.md), MPL-2.0 2, and one each of 0BSD, BSD-3-Clause, MIT-0, MIT OR CC0-1.0, CC-BY-4.0 and LGPL-3.0-or-later. Tailwind's own native binaries are build-time dev dependencies and are not in this graph.

Items for the owner's license review before any distribution:

- `@img/sharp-libvips-*` (LGPL-3.0-or-later): a prebuilt, dynamically loaded libvips. **Required since P1-T02** (ADR-028, owner decision 2026-11-03): the worker sanitises avatars with `sharp`, so it can no longer be dropped (it was previously only Next.js's optional image optimiser). Duty before any distribution: ship the LGPL-3.0 licence text and libvips' copyright notice in third-party notices, state where the corresponding libvips source can be obtained, and keep it dynamically linked and replaceable (the user's relinking right). This records a dependency obligation only; it does not choose the project's own licence.
- `lightningcss` and `lightningcss-darwin-arm64` 1.33.0 (MPL-2.0): not shipped code of ours. They reach the production graph through `better-auth`'s optional `vitest` peer (`better-auth > vitest > vite > lightningcss`), the same way its `drizzle-kit` peer did before the override in `pnpm-workspace.yaml`. Follow-up: a matching `better-auth>vitest: '-'` override (re-check that Better Auth never imports it at runtime), then regenerate this inventory.
- `caniuse-lite` (CC-BY-4.0): browser-support data used at build time; attribution in third-party notices.
- `@fontsource-variable/inter`, `@fontsource-variable/fraunces` (OFL-1.1): font files are copied into the build output, so their copyright notice and license text must ship in third-party notices.

Code license (AGPL-3.0-only recommended) is still an owner decision; no license file has been applied.

## Security advisories

| Scope | Command | Result |
|---|---|---|
| Production | `pnpm audit --prod` | No known vulnerabilities (`artifacts/p0-t01/audit-prod.json`) |
| All, incl. dev | `pnpm audit` | 2 moderate, dev-only (`artifacts/p0-t01/audit-all.json`) |

`pnpm audit:deps` (part of `quality:check` and CI) fails on any production advisory, and on high or critical advisories anywhere, including dev and build tooling.

Accepted dev-only findings, revisit on each dependency update:

1. **esbuild ≤0.24.2** (GHSA-67mh-4wv8-2f99, dev-server CORS) via `drizzle-kit > @esbuild-kit/esm-loader`. Only used to load `drizzle.config.ts` when generating migrations; its dev server is never started. Not on a production path (see the better-auth row). Clears when drizzle-kit drops `@esbuild-kit`.
2. **minimatch <11.0.1** (ReDoS) via `eslint`. Only evaluates repository-authored globs.

Deprecated transitive packages: `@esbuild-kit/core-utils`, `@esbuild-kit/esm-loader` (same drizzle-kit path).

## Local environment deviations (recorded honestly)

- The machine's global Node is 26.7.0 (below the 26.12.1 security floor; pnpm warns `Unsupported engine`). All project scripts ran on the pnpm-downloaded 26.13.0. Running `brew upgrade node` removes the warning.
- macOS sandboxing in the agent session blocked Docker's socket; container commands ran outside it. This does not affect contributors.
