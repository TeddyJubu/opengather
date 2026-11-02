// AT-AUTH-004..006 unit layer: guest-session lifetime, device labels, profile validation and the delivery rule.
import { describe, expect, it } from 'vitest';
import { WORKER, sessionActor } from './actor.ts';
import { deliveryDecision, defaultPreferences } from './notifications.ts';
import { can } from './policy.ts';
import { publicProfile, validateProfile, type ProfileForm } from './profile.ts';
import { describeDevice, guestSessionExpired } from './sessions.ts';

const DAY = 86_400;
const t0 = new Date('2027-01-01T00:00:00Z');
const after = (s: number) => new Date(t0.getTime() + s * 1000);

describe('guest session lifetime (AUTH-004)', () => {
  it('ends a guest session at createdAt + ttl, measured from creation so activity cannot extend it', () => {
    expect(guestSessionExpired({ scope: 'guest', createdAt: t0 }, after(DAY - 1), DAY)).toBe(false);
    expect(guestSessionExpired({ scope: 'guest', createdAt: t0 }, after(DAY), DAY)).toBe(true);
  });
  it('never applies to an account session', () => {
    expect(guestSessionExpired({ scope: 'account', createdAt: t0 }, after(365 * DAY), DAY)).toBe(false);
  });
  it('treats an unreadable creation time as expired (deny by default)', () => {
    expect(guestSessionExpired({ scope: 'guest', createdAt: new Date('nope') }, t0, DAY)).toBe(true);
  });
});

describe('settings policy', () => {
  const user = { id: 'u1', email: 'a@example.test' };
  const account = sessionActor({ user, session: { scope: 'account' } });
  const guest = sessionActor({ user, session: { scope: 'guest', eventId: 'e1' } });
  it('lets only an account manage sessions, profile and notification settings', () => {
    expect(can(account, 'account.settings', 'test')).toBe(true);
    for (const actor of [guest, sessionActor(null), WORKER]) expect(can(actor, 'account.settings', 'test')).toBe(false);
  });
  it('lets a guest mute only the event its session is scoped to', () => {
    expect(can(guest, 'event.mute', 'test', 'e1')).toBe(true);
    expect(can(guest, 'event.mute', 'test', 'e2')).toBe(false);
    expect(can(guest, 'event.mute', 'test')).toBe(false);
    expect(can(account, 'event.mute', 'test', 'e2')).toBe(true);
  });
  it('lets only the worker ask whether a notification may be delivered', () => {
    expect(can(WORKER, 'system.decideNotification', 'test')).toBe(true);
    expect(can(account, 'system.decideNotification', 'test')).toBe(false);
  });
});

describe('describeDevice', () => {
  it.each([
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      'Safari on iPhone',
    ],
    [
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36',
      'Chrome on Android',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 Edg/141.0',
      'Edge on Windows',
    ],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', 'Firefox on Mac'],
    ['', 'Unknown browser'],
    [null, 'Unknown browser'],
  ])('%s → %s', (ua, label) => expect(describeDevice(ua)).toBe(label));
});

const form = (over: Partial<ProfileForm> = {}): ProfileForm => ({
  displayName: 'Nusrat Jahan',
  bio: '',
  birthdayMonth: '',
  birthdayDay: '',
  birthdayVisible: false,
  socialLinks: [],
  ...over,
});
const errorsOf = (over: Partial<ProfileForm>) => {
  const r = validateProfile(form(over));
  return r.ok ? {} : r.errors;
};

describe('validateProfile (AUTH-005)', () => {
  it('accepts a minimal profile and normalises it', () => {
    expect(validateProfile(form({ displayName: '  Nusrat  Jahan ', bio: ' Hi ' }))).toEqual({
      ok: true,
      value: {
        displayName: 'Nusrat Jahan',
        bio: 'Hi',
        birthdayMonth: null,
        birthdayDay: null,
        birthdayVisible: false,
        socialLinks: [],
      },
    });
  });
  it('accepts Unicode names in any script and counts characters, not UTF-16 units', () => {
    expect(validateProfile(form({ displayName: 'নুসরাত জাহান' })).ok).toBe(true);
    expect(validateProfile(form({ displayName: '😀'.repeat(64) })).ok).toBe(true);
    expect(errorsOf({ displayName: '😀'.repeat(65) }).displayName).toMatch(/64/);
  });
  it('requires a display name and refuses control characters', () => {
    expect(errorsOf({ displayName: '   ' }).displayName).toMatch(/Enter/);
    expect(errorsOf({ displayName: 'A\u0000B' }).displayName).toMatch(/characters/);
    expect(errorsOf({ displayName: 'A‮B' }).displayName).toMatch(/characters/);
  });
  it('refuses invisible names and invisible padding, but keeps the joiners real scripts and emoji need', () => {
    for (const bad of ['\u200b', '\u3164', '\u115f', 'Admin\u200b', 'A\u2060B', 'A\u061cB', '\u200dAdmin', 'Admin\u200c'])
      expect(errorsOf({ displayName: bad }).displayName, JSON.stringify(bad)).toBeTruthy();
    // trim() already counts a leading or trailing BOM as whitespace: it is removed, never stored.
    const bom = validateProfile(form({ displayName: '\ufeffAdmin' }));
    expect(bom.ok && bom.value.displayName).toBe('Admin');
    // JS \\s also matches U+FEFF, so one inside a name becomes an ordinary, visible space.
    const inner = validateProfile(form({ displayName: 'Ad\ufeffmin' }));
    expect(inner.ok && inner.value.displayName).toBe('Ad min');
    // ZWNJ inside a Persian word, ZWJ inside a Bengali conjunct and an emoji family are all real text.
    for (const good of ['می\u200cخواهم', 'র\u200d্যাব', '👨\u200d👩\u200d👧'])
      expect(validateProfile(form({ displayName: good })).ok, JSON.stringify(good)).toBe(true);
  });
  it('keeps the bio short and plain', () => {
    expect(validateProfile(form({ bio: 'x'.repeat(160) })).ok).toBe(true);
    expect(errorsOf({ bio: 'x'.repeat(161) }).bio).toMatch(/160/);
    expect(validateProfile(form({ bio: 'Line one\nLine two' })).ok).toBe(true);
  });
  it('stores a month and day only, allowing 29 February and refusing impossible dates', () => {
    const ok = validateProfile(form({ birthdayMonth: '2', birthdayDay: '29', birthdayVisible: true }));
    expect(ok.ok && ok.value).toMatchObject({ birthdayMonth: 2, birthdayDay: 29, birthdayVisible: true });
    expect(errorsOf({ birthdayMonth: '4', birthdayDay: '31' }).birthday).toMatch(/April/);
    expect(errorsOf({ birthdayMonth: '2', birthdayDay: '30' }).birthday).toBeTruthy();
    expect(errorsOf({ birthdayMonth: '13', birthdayDay: '1' }).birthday).toBeTruthy();
    expect(errorsOf({ birthdayMonth: '3', birthdayDay: '' }).birthday).toMatch(/both/);
    expect(errorsOf({ birthdayMonth: '1.5', birthdayDay: '2' }).birthday).toBeTruthy();
  });
  it('does not keep birthday visibility without a birthday', () => {
    const r = validateProfile(form({ birthdayVisible: true }));
    expect(r.ok && r.value.birthdayVisible).toBe(false);
  });
  it('accepts https links on the allowlisted hosts only', () => {
    const r = validateProfile(form({ socialLinks: ['https://www.instagram.com/nusrat', ' https://github.com/nusrat ', ''] }));
    expect(r.ok && r.value.socialLinks).toEqual(['https://www.instagram.com/nusrat', 'https://github.com/nusrat']);
    for (const bad of [
      'http://instagram.com/nusrat', // not https
      'https://instagram.com.evil.example/nusrat', // lookalike suffix
      'https://evilinstagram.com/nusrat', // lookalike prefix
      'https://user:pass@github.com/nusrat', // credentials
      'https://github.com:8443/nusrat', // port
      'https://github.com/', // no profile path
      'javascript:alert(1)',
      'https://example.com/me',
      'https://www.youtube.com/redirect?q=https://evil.example', // query: open redirect
      'https://www.facebook.com/l.php?u=https://evil.example',
      'https://github.com/nusrat#x', // fragment
      'https://github.com//evil.example', // protocol-relative-looking path
    ])
      expect(errorsOf({ socialLinks: [bad] }).socialLinks, bad).toBeTruthy();
  });
  it('names exactly the boxes at fault, counting empty boxes, so the page marks only those', () => {
    const r = validateProfile(
      form({ socialLinks: ['https://github.com/a', '', 'https://example.com/me', 'https://github.com/a', 'nope'] }),
    );
    expect(r.ok === false && r.invalidLinks).toEqual([2, 4]);
    const dup = validateProfile(form({ socialLinks: ['', 'https://github.com/a', 'https://github.com/a'] }));
    expect(dup.ok === false && dup.invalidLinks).toEqual([2]);
  });
  it('limits the number and length of links and refuses duplicates', () => {
    const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => `https://github.com/${n}`);
    expect(errorsOf({ socialLinks: six }).socialLinks).toMatch(/5/);
    expect(errorsOf({ socialLinks: [`https://github.com/${'a'.repeat(200)}`] }).socialLinks).toBeTruthy();
    // Short as typed, long once percent-encoded: the stored form is what is measured.
    expect(errorsOf({ socialLinks: [`https://github.com/${'é'.repeat(40)}`] }).socialLinks).toBeTruthy();
    expect(errorsOf({ socialLinks: ['https://github.com/a', 'https://github.com/a'] }).socialLinks).toMatch(/twice/);
  });
});

describe('publicProfile (contact details private by default)', () => {
  const row = {
    displayName: 'Nusrat',
    bio: 'Hi',
    birthdayMonth: 2,
    birthdayDay: 29,
    birthdayVisible: false,
    socialLinks: ['https://github.com/nusrat'],
    avatarAssetId: null,
    // A contact detail riding along on the stored row: the public view must drop it, not copy it.
    email: 'nusrat+PRIVATE-MARKER@example.test',
  };
  it('never carries a contact detail and hides the birthday unless the owner opts in', () => {
    const view = publicProfile(row);
    expect(Object.keys(view).sort()).toEqual(['avatar', 'bio', 'birthday', 'displayName', 'socialLinks']);
    expect(JSON.stringify(view)).not.toContain('PRIVATE-MARKER');
    expect(view.birthday).toBeNull();
    expect(publicProfile({ ...row, birthdayVisible: true }).birthday).toEqual({ month: 2, day: 29 });
  });
});

describe('deliveryDecision (AUTH-006)', () => {
  const all = defaultPreferences();
  const off = Object.fromEntries(Object.keys(all).map((k) => [k, false])) as typeof all;
  it('delivers every category by default', () => {
    for (const category of ['event', 'conversation', 'community'] as const)
      for (const channel of ['email', 'push'] as const)
        expect(deliveryDecision(all, { muted: false }, { category, channel })).toBe('deliver');
  });
  it('honours a category and channel opt-out independently', () => {
    const prefs = { ...all, 'event:email': false };
    expect(deliveryDecision(prefs, { muted: false }, { category: 'event', channel: 'email' })).toBe('suppressed');
    expect(deliveryDecision(prefs, { muted: false }, { category: 'event', channel: 'push' })).toBe('deliver');
    expect(deliveryDecision(prefs, { muted: false }, { category: 'community', channel: 'email' })).toBe('deliver');
  });
  it('suppresses every non-transactional message of a muted event, whatever the preferences', () => {
    for (const category of ['event', 'conversation', 'community'] as const)
      expect(deliveryDecision(all, { muted: true }, { category, channel: 'email' })).toBe('suppressed');
  });
  it('always delivers transactional receipts, even muted and with everything turned off', () => {
    for (const channel of ['email', 'push'] as const)
      expect(deliveryDecision(off, { muted: true }, { category: 'transactional', channel })).toBe('deliver');
  });
});
