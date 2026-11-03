# Local demo

Development only. Nothing leaves your machine: every email lands in Mailpit.

```sh
pnpm dev         # Postgres + Mailpit (Docker), migrations, web on :3210, worker
pnpm demo:seed   # once, in another terminal; safe to re-run
```

## Sign-in

There are no passwords. Enter one of the seeded addresses, then read the 6-digit code at
http://127.0.0.1:58025 (Mailpit). The worker sends it, so it can take a few seconds. A code works once and expires in
10 minutes.

Seeded addresses, invited to every demo event: `nusrat@example.com`, `rafiq@example.org`, `maya@example.com`,
`lea@opengather.test`. Any other address can create an account at `/sign-in` but sees no invitations.

## Events

| URL | What it shows |
| --- | --- |
| `/e/demo-1` | Bangla title, Asia/Dhaka time |
| `/e/demo-2` | An event that has already ended |
| `/e/demo-3`, `/e/demo-4` | Times across daylight-saving changes |
| `/e/demo-tiny-supper` | 2 seats: a third Going guest is told it is full (waitlists arrive in P2) |

## Things to try

- **Guest:** open an event link, confirm your email, then RSVP Going, Maybe or Can't go. Each guest has its own seat count.
- **Account:** `/sign-in` → `/account` lists your invitations.
- **Settings:** `/settings` includes profile, signed-in devices, notifications, display (theme, motion, contrast),
  blocked people, and your data (export, account deletion).
- **Recovery:** `/recover` finds your invitations again by confirming your email, without an account.
- **Two people:** use a private window for the second address.

The seeded data is a stopgap until the host tools (EVT-*) exist. To reset everything, run
`docker compose -f infra/compose.yaml down -v`, then `pnpm dev` and `pnpm demo:seed`.
