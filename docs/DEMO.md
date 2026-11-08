# Local demo

Development only. Nothing leaves your machine: every email lands in Mailpit.

```sh
pnpm dev         # Postgres + Mailpit (Docker), migrations, web on :3210, worker
pnpm demo:seed   # optional, once, in another terminal; safe to re-run
```

After pulling changes to `packages/*`, restart `pnpm dev`: the running web server does not reload workspace packages.

## Sign-in

There are no passwords. Enter any address at `/sign-in`, then read the 6-digit code at http://127.0.0.1:58025
(Mailpit). The worker sends it, so it can take a few seconds. A code works once and expires in 10 minutes. Any address
works; to play several people at once, use a private window (or another browser) for each.

## Try the whole loop

1. **Host:** sign in, open **Host**, then **Create an event**. Fill in a title, a description (web links become
   clickable, lines starting with `- ` become a list), a date and time, an area such as `Dhanmondi, Dhaka`, an exact
   address, and a number of places. **Create draft** saves it; edits to a draft save themselves.
2. **Publish** it. Copy the link, or invite addresses by email: preview, then send. Each invitation email appears in
   Mailpit, and the guest list shows when each was handed to the mail server.
3. **Guest:** in a private window, open the link. An unlisted event shows its title, time, area and description to
   anyone with the link. Confirm an email address with a code, then answer Going, Maybe or Can't go. The exact address
   appears only once the place is confirmed.
4. **Full:** with 1 place, a second guest who says Going is told the event is full. Waitlists arrive in P2.
5. **Host again:** the guest list shows everyone and their answer. **Remove** frees their place and their link stops
   working. **Edit details** on a published event that people answered asks before moving its time or place. Two tabs
   editing at once: the second save is refused rather than overwriting the first.
6. **Cancel event:** answers close at once, and everyone who said Going or Maybe gets an email.

Visibility choices: **Anyone with the link** (default; forwarding works), **Only people I invite** (the link shows
nothing to anyone else, exactly like a wrong link), **Public** (as unlisted until discovery exists). A draft is visible
to its host only.

## Seeded data (`pnpm demo:seed`)

Invite-only events from before hosting existed, with no host, invited to `nusrat@example.com`, `rafiq@example.org`,
`maya@example.com` and `lea@cool-events.test`:

| URL                   | What it shows                                                       |
| --------------------- | ------------------------------------------------------------------- |
| `/e/demo-1`           | Bangla title, Asia/Dhaka time                                       |
| `/e/demo-2`           | An event that has already ended                                     |
| `/e/demo-3`, `/e/demo-4` | Times across daylight-saving changes                            |
| `/e/demo-tiny-supper` | 2 seats: a third Going guest is told it is full                     |

## Also try

- **Settings:** profile, signed-in devices, notifications, display (theme, motion, contrast), blocked people, and your
  data (export, account deletion). Block a host's address, and their invitation emails to you are not sent.
- **Recovery:** `/recover` finds your invitations again by confirming your email, without an account.

To reset everything, run `docker compose -f infra/compose.yaml down -v`, then `pnpm dev` (and `pnpm demo:seed`).
