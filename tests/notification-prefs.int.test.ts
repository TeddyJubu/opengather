// AT-AUTH-006 integration and authorization: category/channel preferences and per-event mutes on real PostgreSQL, the
// send-time decision the worker makes, and transactional receipts that no preference or mute can stop.
import { afterAll, describe, expect, it } from 'vitest';
import { revokeInvitation, sql } from '@opengather/db';
import {
  ForbiddenError,
  WORKER,
  defaultPreferences,
  loadInvitation,
  loadNotificationSettings,
  mayNotify,
  muteEvent,
  resolveSession,
  saveNotificationPreferences,
  type Actor,
  type Preferences,
} from '@opengather/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
afterAll(() => rt.close());

const actorFor = async (cookie: string) =>
  (await resolveSession(rt.deps, await rt.auth.api.getSession({ headers: new Headers({ cookie }) }))).actor;
const account = async (email = uniqueEmail('notify')) => actorFor((await c.verify(email, { createAccount: true })).cookie!);
const userId = (a: Actor) => (a.kind === 'account' || a.kind === 'guest' ? a.userId : '');
const allOff = () => Object.fromEntries(Object.keys(defaultPreferences()).map((k) => [k, false])) as Preferences;

describe('notification preferences', () => {
  it('start with every category on, save as a whole matrix and read back', async () => {
    const actor = await account();
    expect(await loadNotificationSettings(rt.deps, actor)).toEqual({ preferences: defaultPreferences(), muted: [] });
    const prefs = { ...defaultPreferences(), 'event:email': false, 'community:push': false };
    expect(await saveNotificationPreferences(rt.deps, actor, prefs)).toEqual(prefs);
    expect((await loadNotificationSettings(rt.deps, actor)).preferences).toEqual(prefs);
  });

  it('refuse an unknown key, a missing key or a non-boolean, and keep what was stored', async () => {
    const actor = await account();
    const stored = await saveNotificationPreferences(rt.deps, actor, { ...defaultPreferences(), 'event:push': false });
    for (const bad of [
      { ...defaultPreferences(), 'marketing:email': true },
      Object.fromEntries(Object.entries(defaultPreferences()).filter(([k]) => k !== 'event:email')),
      { ...defaultPreferences(), 'event:email': 'no' },
    ])
      await expect(saveNotificationPreferences(rt.deps, actor, bad as Preferences)).rejects.toBeInstanceOf(TypeError);
    expect((await loadNotificationSettings(rt.deps, actor)).preferences).toEqual(stored);
  });

  it('the worker decision follows the stored preferences at send time', async () => {
    const actor = await account();
    const eventId = (await seedEvent(rt)).id;
    expect(await mayNotify(rt.deps, WORKER, userId(actor), { category: 'event', channel: 'email', eventId })).toBe('deliver');
    await saveNotificationPreferences(rt.deps, actor, { ...defaultPreferences(), 'event:email': false });
    expect(await mayNotify(rt.deps, WORKER, userId(actor), { category: 'event', channel: 'email', eventId })).toBe('suppressed');
    expect(await mayNotify(rt.deps, WORKER, userId(actor), { category: 'event', channel: 'push', eventId })).toBe('deliver');
    expect(await mayNotify(rt.deps, WORKER, userId(actor), { category: 'conversation', channel: 'email' })).toBe('deliver');
  });

  it('refuses an event message that does not name its event, so a mute can never be skipped by omission', async () => {
    const actor = await account();
    await expect(mayNotify(rt.deps, WORKER, userId(actor), { category: 'event', channel: 'email' })).rejects.toBeInstanceOf(
      TypeError,
    );
  });

  it('only the worker may ask for a delivery decision', async () => {
    const actor = await account();
    await expect(mayNotify(rt.deps, actor, userId(actor), { category: 'conversation', channel: 'email' })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});

describe('muting one event', () => {
  it('suppresses that event only, and never a transactional receipt', async () => {
    const email = uniqueEmail('notify-mute');
    const muted = await seedEvent(rt, { title: 'Muted dinner', invite: [email] });
    const other = await seedEvent(rt, { title: 'Other dinner', invite: [email] });
    const actor = await account(email);
    expect(await muteEvent(rt.deps, actor, muted.slug, true)).toEqual({ muted: true });
    expect(await loadInvitation(rt.deps, actor, muted.slug)).toMatchObject({ state: 'invited', muted: true });
    expect(await loadInvitation(rt.deps, actor, other.slug)).toMatchObject({ state: 'invited', muted: false });
    const id = userId(actor);
    for (const category of ['event', 'conversation', 'community'] as const)
      expect(await mayNotify(rt.deps, WORKER, id, { category, channel: 'email', eventId: muted.id })).toBe('suppressed');
    expect(await mayNotify(rt.deps, WORKER, id, { category: 'event', channel: 'email', eventId: other.id })).toBe('deliver');
    // A receipt for the muted event still goes out, even with every category turned off as well.
    await saveNotificationPreferences(rt.deps, actor, allOff());
    for (const channel of ['email', 'push'] as const)
      expect(await mayNotify(rt.deps, WORKER, id, { category: 'transactional', channel, eventId: muted.id })).toBe('deliver');
    expect((await loadNotificationSettings(rt.deps, actor)).muted).toEqual([
      { eventId: muted.id, slug: muted.slug, title: 'Muted dinner' },
    ]);
  });

  it('unmuting restores delivery, and muting twice is harmless', async () => {
    const email = uniqueEmail('notify-unmute');
    const event = await seedEvent(rt, { invite: [email] });
    const actor = await account(email);
    await muteEvent(rt.deps, actor, event.slug, true);
    await muteEvent(rt.deps, actor, event.slug, true);
    await muteEvent(rt.deps, actor, event.slug, false);
    expect(await mayNotify(rt.deps, WORKER, userId(actor), { category: 'event', channel: 'email', eventId: event.id })).toBe(
      'deliver',
    );
    expect((await loadNotificationSettings(rt.deps, actor)).muted).toEqual([]);
  });

  it('a guest can mute the one event its session is for, and no other', async () => {
    const email = uniqueEmail('notify-guest');
    const mine = await seedEvent(rt, { invite: [email] });
    const elsewhere = await seedEvent(rt, { invite: [email] });
    const guest = await actorFor((await c.verify(email, { guestEvent: mine.slug })).cookie!);
    expect(guest.kind).toBe('guest');
    expect(await muteEvent(rt.deps, guest, mine.slug, true)).toEqual({ muted: true });
    await expect(muteEvent(rt.deps, guest, elsewhere.slug, true)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await loadInvitation(rt.deps, guest, mine.slug)).toMatchObject({ state: 'invited', muted: true });
    // Settings (the matrix) stay account-only.
    await expect(loadNotificationSettings(rt.deps, guest)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveNotificationPreferences(rt.deps, guest, defaultPreferences())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('after the invitation is revoked, the event leaves the muted list and can still be unmuted', async () => {
    const email = uniqueEmail('notify-revoked');
    const event = await seedEvent(rt, { title: 'PRIVATE-MARKER revoked party', invite: [email] });
    const actor = await account(email);
    await muteEvent(rt.deps, actor, event.slug, true);
    await revokeInvitation(rt.deps.db, event.id, email, new Date());
    // The person no longer sees that event's title, and an unmute (which grants nothing) is not stuck.
    expect(JSON.stringify(await loadNotificationSettings(rt.deps, actor))).not.toContain('PRIVATE-MARKER');
    expect(await muteEvent(rt.deps, actor, event.slug, false)).toEqual({ muted: false });
    // Muting again needs the invitation.
    await expect(muteEvent(rt.deps, actor, event.slug, true)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('refuses without an active invitation, for an unknown link, and for an anonymous caller; nothing is stored', async () => {
    const email = uniqueEmail('notify-uninvited');
    const event = await seedEvent(rt, { invite: [email] });
    const stranger = await account();
    const actor = await account(email);
    await expect(muteEvent(rt.deps, stranger, event.slug, true)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(muteEvent(rt.deps, actor, 'no-such-event', true)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(muteEvent(rt.deps, { kind: 'anonymous' }, event.slug, true)).rejects.toBeInstanceOf(ForbiddenError);
    await revokeInvitation(rt.deps.db, event.id, email, new Date());
    await expect(muteEvent(rt.deps, actor, event.slug, true)).rejects.toBeInstanceOf(ForbiddenError);
    const [row] = (await rt.deps.db.execute(sql`select count(*)::int as n from event_mutes where event_id = ${event.id}`)).rows;
    expect(row).toEqual({ n: 0 });
  });
});
