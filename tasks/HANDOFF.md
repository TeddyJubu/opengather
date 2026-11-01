# Next implementation session

## Current reality (2026-11-01)

Private GitHub repository `TeddyJubu/opengather`, default branch `main`. CI (`.github/workflows/ci.yml`) runs `pnpm quality:check` on pushes and pull requests, plus an OSV-Scanner dependency review on pull requests (ADR-020). A clean checkout runs with `pnpm install && pnpm dev` (PostgreSQL + Mailpit in Docker, migrations, web at http://127.0.0.1:3210, worker).

| Task | Status |
|---|---|
| P0-T01 (FND-001..003) | done |
| P0-T02 (FND-004..007) | done. FND-005 proved by hosted PR run 41245339700. |
| P0-T03 (FND-008..010) | planned; dependencies met |

## Last verification (actually run)

| Command | Exit | Artifact |
|---|---|---|
| GitHub Actions CI on pull request 1 (Quality check + Dependency review) | success | https://github.com/TeddyJubu/opengather/actions/runs/41245339700 |
| `pnpm verify:task -- P0-T02` | 0 | artifacts/verify/P0-T02.json |
| `pnpm verify:task -- P0-T01` | 0 | artifacts/verify/P0-T01.json |

## Next action

Start P0-T03 on a new branch: FND-008 licensed identity/assets, FND-009 design-system foundation, FND-010 deterministic seed with Dhaka and DST zones plus a controllable clock. Read its acceptance in `tasks/backlog.json` and `docs/DESIGN_SPEC.md` first.

## Known limits carried forward

- The FND-003 lint boundary is pattern-based; dynamic `import()` built from a string is a code-review concern.
- `/system`'s static loading shell ships in the 404 payload. The source is public and no status data leaks; the e2e test asserts that.
- Layer waivers live in `tasks/test-contracts.json` (`layer_coverage`). Reviewers should challenge them. Current waivers: AT-FND-002 authorization, AT-FND-006 integration and authorization, AT-FND-007 unit and authorization.
- `recreateDatabase` guards by database name only (the URL is a test constant).
- No branch protection on `main`: a pull request can edit the workflow or `scripts/osv-diff.mjs` to pass its own checks (ADR-020). Required checks on a private repository need a paid GitHub plan or a public repository.
- Two moderate dev-only advisories remain (esbuild via drizzle-kit, minimatch via eslint; docs/VERSIONS.md).

## Environment notes

- Local global Node is 26.7.0 (below the 26.12.1 security floor), so pnpm warns `Unsupported engine`; scripts still run on the pinned 26.13.0 that pnpm downloads. Fix with `brew upgrade node`.
- In the agent sandbox, Docker's socket, OrbStack startup, the pnpm store and local ports need sandbox bypass; contributors are unaffected.
- New desktop-app worktrees (`.claude/worktrees/*`) get a clone of the root `node_modules` only, without the per-package `apps/*/node_modules` and `packages/*/node_modules`. Lint passes, but typecheck and `packages/db` tests fail with `Cannot find module 'drizzle-orm'`. Run `pnpm install --frozen-lockfile --offline` first, outside the sandbox. Inside it, pnpm falls back to an empty worktree-local store and asks to delete `node_modules`; do not force that with `CI=true`.
- `NODE_USE_SYSTEM_CA=1` in the shell makes the sandboxed Node print "failed to copy trust settings"; this is harmless noise.

## Outstanding owner decisions

Working name and license (AGPL-3.0-only recommended; note the LGPL libvips item in docs/VERSIONS.md), git init/first commit, hosting, real email sender, payments, messaging, native accounts, branch protection. None block P0-T03.
