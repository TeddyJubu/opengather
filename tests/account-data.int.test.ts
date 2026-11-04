// AT-AUTH-007..010 integration and authorization on real PostgreSQL and real files: blocks, display preferences, the
// private export, account deletion (files, seats, sessions) and invitation recovery after a fresh code.
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@opengather/db';
import {
  DEFAULT_DISPLAY,
  EXPORT_TTL_MS,
  ForbiddenError,
  WORKER,
  blockAddress,
  displayFor,
  exportStatus,
  listBlocks,
  mayContact,
  openRecoveredInvitation,
  processAvatar,
  processDeletion,
  processExport,
  readExport,
  recoverableInvitations,
  requestDeletion,
  requestExport,
  respondToInvitation,
  saveDisplay,
  saveProfile,
  sessionActor,
  unblockAddress,
  uploadAvatar,
  type Actor,
  type Display,
} from '@opengather/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const root = mkdtempSync(join(tmpdir(), 'opengather-account-data-test-'));
const rt = testRuntime({ STORAGE_ROOT: root });
const c = client(rt);
afterAll(async () => {
  await rt.close();
  rmSync(root, { recursive: true, force: true });
});

type Signed = { actor: Actor; cookie: string; sessionId: string; email: string };
async function signIn(email: string, extra: object): Promise<Signed> {
  c.advance(61); // past the per-address resend delay, so one address can sign in twice
  const { status, cookie } = await c.verify(email, extra);
  expect(status).toBe(200);
  const s = await c.session(cookie!);
  return { actor: sessionActor(s), cookie: cookie!, sessionId: (s!.session as unknown as { id: string }).id, email };
}
const account = (email = uniqueEmail('acct')) => signIn(email, { createAccount: true });
const userId = (a: Actor) => (a.kind === 'account' || a.kind === 'guest' ? a.userId : '');
const one = async (q: ReturnType<typeof sql>) => (await rt.deps.db.execute(q)).rows[0];
const files = (dir: string) => {
  try {
    return readdirSync(join(root, dir));
  } catch {
    return [];
  }
};

describe('blocking (AUTH-007)', () => {
  it('stores a block by address, is symmetric for contact checks, and can be undone', async () => {
    const me = await account();
    const other = uniqueEmail('blocked');
    expect(await blockAddress(rt.deps, me.actor, `  ${other.toUpperCase()} `)).toEqual({ status: 'blocked' });
    expect(await blockAddress(rt.deps, me.actor, other)).toEqual({ status: 'blocked' });
    expect((await listBlocks(rt.deps, me.actor)).map((b) => b.email)).toEqual([other]);
    // Neither direction may contact, invite or discover the other.
    expect(await mayContact(rt.deps, me.email, other)).toBe(false);
    expect(await mayContact(rt.deps, other, me.email)).toBe(false);
    expect(await mayContact(rt.deps, me.email, uniqueEmail('stranger'))).toBe(true);
    expect(await unblockAddress(rt.deps, me.actor, other)).toEqual({ removed: true });
    expect(await unblockAddress(rt.deps, me.actor, other)).toEqual({ removed: false });
    expect(await mayContact(rt.deps, other, me.email)).toBe(true);
  });

  it('refuses a malformed address and the person themself', async () => {
    const me = await account();
    expect(await blockAddress(rt.deps, me.actor, 'not-an-address')).toEqual({ status: 'invalid' });
    expect(await blockAddress(rt.deps, me.actor, me.email.toUpperCase())).toEqual({ status: 'self' });
  });

  it('is an account setting: a guest or a visitor cannot block or list blocks', async () => {
    const email = uniqueEmail('guest-block');
    const guest = await signIn(email, { guestEvent: (await seedEvent(rt, { invite: [email] })).slug });
    await expect(blockAddress(rt.deps, guest.actor, uniqueEmail('x'))).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listBlocks(rt.deps, { kind: 'anonymous' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('display preferences (AUTH-010)', () => {
  it('follow the device by default, persist across sessions, and refuse an unknown value', async () => {
    const email = uniqueEmail('display');
    const first = await account(email);
    expect(await displayFor(rt.deps, first.actor)).toEqual(DEFAULT_DISPLAY);
    const chosen: Display = { theme: 'dark', motion: 'reduce', contrast: 'more' };
    expect(await saveDisplay(rt.deps, first.actor, chosen)).toEqual(chosen);
    // A fresh sign-in (another device) reads the same stored choice.
    const second = await signIn(email, {});
    expect(await displayFor(rt.deps, second.actor)).toEqual(chosen);
    await expect(saveDisplay(rt.deps, first.actor, { ...chosen, theme: 'neon' } as unknown as Display)).rejects.toBeInstanceOf(
      TypeError,
    );
    expect(await displayFor(rt.deps, first.actor)).toEqual(chosen);
  });

  it('a visitor follows the device and cannot save', async () => {
    expect(await displayFor(rt.deps, { kind: 'anonymous' })).toEqual(DEFAULT_DISPLAY);
    await expect(saveDisplay(rt.deps, { kind: 'anonymous' }, DEFAULT_DISPLAY)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('private export (AUTH-008)', () => {
  it('queues once, is assembled by the worker, is readable only by its owner, and expires', async () => {
    const me = await account();
    const blocked = uniqueEmail('in-export');
    await blockAddress(rt.deps, me.actor, blocked);
    // Someone else's block against this person is theirs, and never appears in this export.
    const blocker = await account();
    await blockAddress(rt.deps, blocker.actor, me.email);

    expect(await exportStatus(rt.deps, me.actor)).toEqual({ state: 'none' });
    const { id } = await requestExport(rt.deps, me.actor);
    expect(await requestExport(rt.deps, me.actor)).toEqual({ id });
    expect(await exportStatus(rt.deps, me.actor)).toEqual({ state: 'queued' });

    await expect(processExport(rt.deps, me.actor, id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await processExport(rt.deps, WORKER, id)).toBe('ready');
    expect(await processExport(rt.deps, WORKER, id)).toBe('skipped');
    expect(await exportStatus(rt.deps, me.actor)).toMatchObject({ state: 'ready', id });

    const doc = JSON.parse(new TextDecoder().decode((await readExport(rt.deps, me.actor, id))!));
    expect(doc).toMatchObject({ format: 'opengather-export/1', account: { email: me.email }, blocks: [{ email: blocked }] });
    expect(JSON.stringify(doc)).not.toContain(blocker.email);
    expect(JSON.stringify(doc)).not.toContain(userId(me.actor));

    // Anyone else, a visitor or a malformed id gets nothing (a 404 at the route).
    expect(await readExport(rt.deps, blocker.actor, id)).toBeNull();
    expect(await readExport(rt.deps, { kind: 'anonymous' }, id)).toBeNull();
    expect(await readExport(rt.deps, me.actor, '../etc/passwd')).toBeNull();

    const before = rt.deps.now;
    rt.deps.now = () => new Date(before().getTime() + EXPORT_TTL_MS + 1000);
    try {
      expect(await readExport(rt.deps, me.actor, id)).toBeNull();
      expect(await exportStatus(rt.deps, me.actor)).toEqual({ state: 'expired' });
      expect(files(join('exports', id))).toEqual([]);
    } finally {
      rt.deps.now = before;
    }
  });

  it('a guest session cannot request an export', async () => {
    const email = uniqueEmail('guest-export');
    const guest = await signIn(email, { guestEvent: (await seedEvent(rt, { invite: [email] })).slug });
    await expect(requestExport(rt.deps, guest.actor)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('account deletion (AUTH-008)', () => {
  it('needs the typed address, ends every session at once, then removes avatar files and returns seats', async () => {
    const email = uniqueEmail('delete');
    const me = await account(email);
    const elsewhere = await signIn(email, {});
    await saveProfile(rt.deps, me.actor, {
      displayName: 'Leaving',
      bio: '',
      birthdayMonth: '',
      birthdayDay: '',
      birthdayVisible: false,
      socialLinks: [],
    });
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#4a7' } })
      .png()
      .toBuffer();
    const up = await uploadAvatar(rt.deps, me.actor, new Uint8Array(png));
    if (up.status !== 'processing') throw new Error(`upload returned ${up.status}`);
    expect(await processAvatar(rt.deps, WORKER, up.assetId)).toBe('ready');
    expect(files(join('avatars', up.assetId)).length).toBeGreaterThan(0);

    const event = await seedEvent(rt, { capacity: 10, invite: [email] });
    await respondToInvitation(rt.deps, me.actor, event.slug, 'going');
    expect(await one(sql`select confirmed_seats from event_capacity where event_id = ${event.id}`)).toEqual({
      confirmed_seats: 1,
    });

    expect(await requestDeletion(rt.deps, me.actor, 'someone-else@example.test')).toEqual({ status: 'mismatch' });
    expect(await c.session(elsewhere.cookie)).not.toBeNull();
    expect(await requestDeletion(rt.deps, me.actor, ` ${email.toUpperCase()} `)).toEqual({ status: 'scheduled' });
    // The success response means nobody is signed in as them any more, on any device.
    expect(await c.session(me.cookie)).toBeNull();
    expect(await c.session(elsewhere.cookie)).toBeNull();

    const { id } = (await one(sql`select id from account_deletions where user_id = ${userId(me.actor)}`)) as { id: string };
    await expect(processDeletion(rt.deps, me.actor, id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await processDeletion(rt.deps, WORKER, id)).toBe('completed');
    expect(await processDeletion(rt.deps, WORKER, id)).toBe('skipped');

    expect(files(join('avatars', up.assetId))).toEqual([]);
    expect(await one(sql`select confirmed_seats from event_capacity where event_id = ${event.id}`)).toEqual({
      confirmed_seats: 0,
    });
    expect(await one(sql`select count(*)::int as n from auth_users where email = ${email}`)).toEqual({ n: 0 });
    expect(await one(sql`select state from account_deletions where id = ${id}`)).toEqual({ state: 'completed' });
    // The host's invitation list keeps the address (ADR-030); only the person's own records go.
    expect(await one(sql`select count(*)::int as n from invitations where event_id = ${event.id}`)).toEqual({ n: 1 });
  });
});

describe('invitation recovery (AUTH-009)', () => {
  it('a fresh code with no event lists that address’s invitations and opens one, narrowing the session', async () => {
    const email = uniqueEmail('recover');
    const event = await seedEvent(rt, { title: 'Recovered picnic', invite: [email] });
    await seedEvent(rt, { title: 'Not theirs', invite: [uniqueEmail('someone')] });

    const unscoped = await signIn(email, {});
    expect(unscoped.actor).toMatchObject({ kind: 'guest', eventId: null });
    const list = await recoverableInvitations(rt.deps, unscoped.actor);
    expect(list.map((i) => i.title)).toEqual(['Recovered picnic']);

    expect(await openRecoveredInvitation(rt.deps, unscoped.actor, unscoped.sessionId, event.slug)).toEqual({ slug: event.slug });
    expect((await c.session(unscoped.cookie))!.session).toMatchObject({ scope: 'guest', eventId: event.id });
  });

  it('a forwarded link proves nothing: another address, or an event-scoped session, is refused', async () => {
    const owner = uniqueEmail('recover-owner');
    const event = await seedEvent(rt, { invite: [owner] });
    const other = await signIn(uniqueEmail('forwarded'), {});
    await expect(openRecoveredInvitation(rt.deps, other.actor, other.sessionId, event.slug)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect((await c.session(other.cookie))!.session).toMatchObject({ eventId: null });

    // A session already bound to one event never widens, even for the same address.
    const otherEvent = await seedEvent(rt, { invite: [owner] });
    const scoped = await signIn(owner, { guestEvent: otherEvent.slug });
    await expect(recoverableInvitations(rt.deps, scoped.actor)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(openRecoveredInvitation(rt.deps, scoped.actor, scoped.sessionId, event.slug)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(recoverableInvitations(rt.deps, { kind: 'anonymous' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('export retry after the worker gave up (P1-T03 review)', () => {
  it('queues a stale queued export again instead of blocking every later request', async () => {
    const me = await account();
    const { id } = await requestExport(rt.deps, me.actor);
    const jobs = async () =>
      (await one(sql`select count(*)::int as n from pgboss.job where name = 'account-export' and data->>'exportId' = ${id}`)) as {
        n: number;
      };
    const before = (await jobs()).n;
    // Still fresh: asking again reuses the queued export and queues nothing new.
    expect(await requestExport(rt.deps, me.actor)).toEqual({ id });
    expect((await jobs()).n).toBe(before);
    // Older than every retry could take: the same export is queued again.
    await rt.deps.db.execute(sql`update export_jobs set created_at = now() - interval '2 hours' where id = ${id}`);
    expect(await requestExport(rt.deps, me.actor)).toEqual({ id });
    expect((await jobs()).n).toBe(before + 1);
  });
});

describe('PR #6 review fixes (AUTH-008)', () => {
  it('two runs of one export job leave the served file in place', async () => {
    const me = await account();
    const { id } = await requestExport(rt.deps, me.actor);
    // Force the race: both runs write the file before either marks it ready.
    const storage = rt.deps.storage;
    const put = storage.put.bind(storage);
    let written = 0;
    let release!: () => void;
    const both = new Promise<void>((r) => (release = r));
    storage.put = async (key, bytes) => {
      await put(key, bytes);
      if (++written === 2) release();
      await both;
    };
    try {
      const runs = await Promise.all([processExport(rt.deps, WORKER, id), processExport(rt.deps, WORKER, id)]);
      expect(runs.sort()).toEqual(['ready', 'skipped']);
    } finally {
      storage.put = put;
    }
    expect(await readExport(rt.deps, me.actor, id)).not.toBeNull();
  });

  it('an answer racing the deletion never leaves a seat counted for a deleted person', async () => {
    const people = await Promise.all([0, 1, 2, 3, 4].map(() => account()));
    const event = await seedEvent(rt, { capacity: 10, invite: people.map((p) => p.email) });
    for (const p of people) await requestDeletion(rt.deps, p.actor, p.email);
    await Promise.all(
      people.map(async (p) => {
        const { id } = (await one(sql`select id from account_deletions where user_id = ${userId(p.actor)}`)) as { id: string };
        await Promise.all([
          // Either order is fine: the answer lands first and is returned, or it finds the identity gone.
          respondToInvitation(rt.deps, p.actor, event.slug, 'going').catch((e) => expect(e).toBeInstanceOf(ForbiddenError)),
          processDeletion(rt.deps, WORKER, id),
        ]);
      }),
    );
    expect(await one(sql`select confirmed_seats from event_capacity where event_id = ${event.id}`)).toEqual({
      confirmed_seats: 0,
    });
  });
});
