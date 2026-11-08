# Identity and asset license record

Recorded 2026-11-01 for P0-T03 (FND-008). `tests/assets.unit.test.ts` fails if a font package or committed media file is missing here, if a code license file appears before the owner decides, if any `.ts`, `.tsx`, `.css`, `.mjs`, `.json` or `.md` file under `apps/` or `packages/` mentions Partiful, or if one of those files spells the product name "Cool Events" outside `packages/domain/src/brand.ts`. Only test files there (`*.unit.test.ts`, `*.int.test.ts`, `*.e2e.ts`, `*.a11y.ts`) may use the name, so a package README or `package.json` must not. Files outside `apps/` and `packages/` (repository docs, root tests and configuration) are not scanned. `e2e/assets.e2e.ts` proves pages load fonts from the app's own origin and nothing from a third party.

## Identity

"Cool Events" is a **working name and a placeholder**, not a trademark claim. The name lives in one constant (`PRODUCT_NAME` in `packages/domain/src/brand.ts`); the footer of every page says it is a working name. Choosing the final name is an owner decision.

The visual identity is original: the palette and type choices come from `docs/DESIGN_SPEC.md` baseline tokens. No Partiful name, logo, artwork, layout copy, private API, or scraped guest data is used, and nothing claims affiliation with Partiful.

## Code

| Item | License | Status |
|---|---|---|
| Project source code | Not yet chosen | **Owner decision.** AGPL-3.0-only is recommended (PRD); no license file is applied until the owner decides. |
| Third-party npm packages | Per package | Recorded in `docs/VERSIONS.md` (direct dependencies and the production license inventory). |
| UI primitives | Project code | Written for this project in the shadcn style (copy-in components, no shadcn registry download). Radix `Slot` is used as an MIT package. |

## Icons

No icon set or icon files are shipped. Navigation and status use text labels and Unicode symbols (●, ✕, ?) from the system font. Before adding an icon library, record its package, version and license here (prefer ISC, MIT or Apache-2.0 sets such as Lucide).

## Fonts

Self-hosted at build time by `next/font/local` from npm packages; the browser never contacts a font CDN. Latin subset only; other scripts, including Bengali, use system fonts named in the `--font-sans` and `--font-display` fallbacks in `apps/web/app/globals.css`.

| Package | Version | License | Use | Files |
|---|---|---|---|---|
| `@fontsource-variable/inter` | 5.3.0 | OFL-1.1 | UI sans (variable weight 100-900) | `files/inter-latin-wght-normal.woff2` |
| `@fontsource-variable/fraunces` | 5.3.0 | OFL-1.1 | Display headings for invitations (variable weight 100-900) | `files/fraunces-latin-wght-normal.woff2` |

The SIL Open Font License 1.1 allows bundling and redistribution with software, including commercial use, as long as the fonts are not sold on their own and the license travels with them. The copyright notices and license text are in each package's `LICENSE` file; distributed builds must include them in third-party notices.

## Demo media

None. No photos, illustrations, video or audio are committed or downloaded. Seed data (`packages/test-support/src/seed.ts`) is invented text: fictional people at reserved domains (`example.com`, `example.org`, `.test`), and phone numbers for format tests only (see that file before using them anywhere a message could be sent). Future demo media must be original work or carry a license that allows redistribution, listed here by file path.

## Themes

No event themes exist yet. The light and dark palettes in `apps/web/app/globals.css` are original project tokens. Themes arrive in P1 (12 original themes) and P3 (24); each theme's artwork and fonts must be listed here with source, author and license before it ships (`docs/DESIGN_SPEC.md` "Theme and artwork system").

## Committed media files

None. Every font, image, icon, video or audio file committed under `apps/` or `packages/` must be listed in this section by repository path, with its source and license.
