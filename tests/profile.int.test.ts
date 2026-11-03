// AT-AUTH-005 integration and authorization: profile editing on real PostgreSQL, validation that keeps the stored
// profile, account-only access, and contact details that never reach the view other people get.
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@opengather/db';
import { ForbiddenError, loadProfile, resolveSession, saveProfile, type Actor, type ProfileForm } from '@opengather/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
afterAll(() => rt.close());

const actorFor = async (cookie: string) =>
  (await resolveSession(rt.deps, await rt.auth.api.getSession({ headers: new Headers({ cookie }) }))).actor;
const account = async (email = uniqueEmail('profile')) => actorFor((await c.verify(email, { createAccount: true })).cookie!);
const form = (over: Partial<ProfileForm> = {}): ProfileForm => ({
  displayName: 'Tahmina Akter',
  bio: 'Supper clubs and long walks.',
  birthdayMonth: '7',
  birthdayDay: '14',
  birthdayVisible: false,
  socialLinks: ['https://github.com/tahmina'],
  ...over,
});
// A marker in every private field (docs/PERMISSIONS.md privacy fixtures): it must never reach another person's view.
const marker = (email: string) => email.replace('@', '+PRIVATE-MARKER@');
/** The PostgreSQL constraint that refused a query (Drizzle wraps the driver error in `cause`). */
const refusedBy = (query: Promise<unknown>) =>
  query.then(
    () => null,
    (err: { cause?: { constraint?: string } }) => err.cause?.constraint ?? 'unknown',
  );

describe('profile editing', () => {
  it('starts empty, saves, and reads back exactly what was saved', async () => {
    const actor = await account();
    expect(await loadProfile(rt.deps, actor)).toMatchObject({ preview: null, updatedAt: null, form: { displayName: '' } });
    const saved = await saveProfile(rt.deps, actor, form({ displayName: 'তাহমিনা আক্তার' }));
    expect(saved).toEqual({
      status: 'saved',
      preview: {
        displayName: 'তাহমিনা আক্তার',
        avatar: null,
        bio: 'Supper clubs and long walks.',
        socialLinks: ['https://github.com/tahmina'],
        birthday: null,
      },
    });
    expect((await loadProfile(rt.deps, actor)).form).toEqual(form({ displayName: 'তাহমিনা আক্তার' }));
  });

  it('a refused save changes nothing and names every invalid field', async () => {
    const actor = await account();
    await saveProfile(rt.deps, actor, form());
    const before = (await loadProfile(rt.deps, actor)).form;
    const r = await saveProfile(
      rt.deps,
      actor,
      form({ displayName: '', birthdayMonth: '4', birthdayDay: '31', socialLinks: ['https://github.com.evil.example/x'] }),
    );
    expect(r.status).toBe('invalid');
    expect(r.status === 'invalid' && Object.keys(r.errors).sort()).toEqual(['birthday', 'displayName', 'socialLinks']);
    expect((await loadProfile(rt.deps, actor)).form).toEqual(before);
  });

  it('the database refuses what validation would refuse, even if a caller skipped it', async () => {
    const actor = await account();
    if (actor.kind !== 'account') throw new Error('expected an account');
    expect(
      await refusedBy(
        rt.deps.db.execute(
          sql`insert into profiles (user_id, display_name, bio) values (${actor.userId}, ${'x'.repeat(65)}, '')`,
        ),
      ),
    ).toBe('profiles_display_name');
    expect(
      await refusedBy(
        rt.deps.db.execute(
          sql`insert into profiles (user_id, display_name, birthday_month, birthday_day) values (${actor.userId}, 'A', 2, null)`,
        ),
      ),
    ).toBe('profiles_birthday');
    expect(
      await refusedBy(
        rt.deps.db.execute(
          sql`insert into profiles (user_id, display_name, birthday_month, birthday_day) values (${actor.userId}, 'A', 4, 31)`,
        ),
      ),
    ).toBe('profiles_birthday');
    expect(
      await refusedBy(
        rt.deps.db.execute(
          sql`insert into profiles (user_id, display_name, social_links) values (${actor.userId}, 'A', ${'{a,b,c,d,e,f}'}::text[])`,
        ),
      ),
    ).toBe('profiles_social_links');
  });

  it('each person edits only their own profile', async () => {
    const alice = await account();
    const bob = await account();
    await saveProfile(rt.deps, alice, form({ displayName: 'Alice' }));
    await saveProfile(rt.deps, bob, form({ displayName: 'Bob' }));
    expect((await loadProfile(rt.deps, alice)).form.displayName).toBe('Alice');
    expect((await loadProfile(rt.deps, bob)).form.displayName).toBe('Bob');
  });
});

describe('who may edit a profile', () => {
  it('a guest session and an anonymous caller can neither read nor save one', async () => {
    const email = uniqueEmail('profile-guest');
    const event = await seedEvent(rt, { invite: [email] });
    const guest = await actorFor((await c.verify(email, { guestEvent: event.slug })).cookie!);
    expect(guest.kind).toBe('guest');
    const anonymous: Actor = { kind: 'anonymous' };
    for (const actor of [guest, anonymous]) {
      await expect(loadProfile(rt.deps, actor)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(saveProfile(rt.deps, actor, form())).rejects.toBeInstanceOf(ForbiddenError);
    }
    const [row] = (
      await rt.deps.db.execute(
        sql`select count(*)::int as n from profiles p join auth_users u on u.id = p.user_id where u.email = ${email}`,
      )
    ).rows;
    expect(row).toEqual({ n: 0 });
  });

  it('the auth library cannot be used to edit the profile or email over HTTP', async () => {
    const email = uniqueEmail('profile-http');
    const { cookie } = await c.verify(email, { createAccount: true });
    for (const path of ['/update-user', '/change-email', '/delete-user'])
      expect((await c.call(path, { body: { name: 'Mallory', newEmail: 'm@example.test' }, cookie })).status, path).toBe(404);
    const [user] = (await rt.deps.db.execute(sql`select name, email from auth_users where email = ${email}`)).rows;
    expect(user).toMatchObject({ email });
    expect((user as { name: string }).name).not.toBe('Mallory');
  });
});

describe('contact details are private by default', () => {
  it('the view other people get carries no email, and the birthday only when the owner shows it', async () => {
    const email = uniqueEmail('profile-private');
    const actor = await account(email);
    await saveProfile(rt.deps, actor, form({ bio: 'Reach me at the event', birthdayMonth: '2', birthdayDay: '29' }));
    const hidden = await loadProfile(rt.deps, actor);
    // The owner sees their own email on the settings page; the preview of what others see never includes it.
    expect(hidden.email).toBe(email);
    expect(JSON.stringify(hidden.preview)).not.toContain(email.split('@')[0]!);
    expect(hidden.preview?.birthday).toBeNull();

    await saveProfile(rt.deps, actor, form({ birthdayMonth: '2', birthdayDay: '29', birthdayVisible: true }));
    expect((await loadProfile(rt.deps, actor)).preview?.birthday).toEqual({ month: 2, day: 29 });
  });

  it('a private marker in the email never appears in the preview, whatever the profile says', async () => {
    const email = marker(uniqueEmail('profile-marker'));
    const actor = await account(email);
    const r = await saveProfile(rt.deps, actor, form({ displayName: 'Marker test' }));
    expect(JSON.stringify(r)).not.toContain('PRIVATE-MARKER');
  });
});
