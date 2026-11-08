# Cool Events (working name)

Open-source, self-hostable invitations and RSVPs. Early development: the P0 foundation is in place. The product specification starts at [README_START_HERE.md](README_START_HERE.md).

## Requirements

- Node.js 26 and pnpm 10.28 (pnpm downloads the pinned Node 26.13.0 for project scripts)
- Docker with Compose (Docker Desktop, OrbStack, or Docker Engine on Linux)

No paid accounts or credentials are needed. Local mode uses loopback defaults, so no `.env` file is required. See [.env.example](.env.example) for the settings production must provide.

## Start everything

```sh
pnpm install
pnpm dev
```

`pnpm dev` starts PostgreSQL and Mailpit in Docker, applies migrations, then runs the web app and the worker:

| Service | URL |
|---|---|
| Web app | http://127.0.0.1:3210 |
| System status (development only) | http://127.0.0.1:3210/system |
| Captured email (Mailpit) | http://127.0.0.1:58025 |
| PostgreSQL | `postgres://cool_events:cool_events@127.0.0.1:55432/cool_events` |

All ports bind to loopback. Use `pnpm infra:down` to stop the containers; data persists in the `cool-events_pgdata` volume.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Containers, migrations, web (Next.js dev) and worker with reload |
| `pnpm build` | Production build of the web app |
| `pnpm lint` | ESLint, including the import-boundary rules |
| `pnpm typecheck` | Strict TypeScript across every package |
| `pnpm test:unit` | Pure logic, policy and repository-structure tests |
| `pnpm test:integration` | Real PostgreSQL (fresh `cool_events_test` database), pg-boss and Mailpit |
| `pnpm test:e2e` | Playwright against the production build plus a real worker. Run `pnpm build` first. |
| `pnpm test:a11y` | axe WCAG 2.2 AA checks in light and dark. Run `pnpm build` first. |
| `pnpm quality:check` | All of the above, plus the production dependency audit |
| `pnpm verify:task -- P0-T01` | Runs the tests mapped to a backlog task's acceptance contracts and writes `artifacts/verify/<task>.json` |
| `pnpm db:generate` / `pnpm db:migrate` | Generate a reviewed SQL migration from the schema / apply migrations |

## Layout

```text
apps/web          Next.js routes and pages. Only src/server (server-only) may call the domain.
apps/worker       pg-boss job handlers and heartbeat; runs TypeScript directly on Node 26
packages/domain   Actors, policy, ports, and services shared by web and worker
packages/db       Drizzle schema, repositories, committed SQL migrations
packages/adapters Config, SMTP email, pg-boss runtime (the shared composition root)
infra             Local Docker Compose services
tests, e2e        Cross-package integration, structure, browser and accessibility tests
```

Dependency versions, licenses and advisories are recorded in [docs/VERSIONS.md](docs/VERSIONS.md).
