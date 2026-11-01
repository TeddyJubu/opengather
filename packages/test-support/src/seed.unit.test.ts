// AT-FND-010: deterministic seed users and events, including Asia/Dhaka and DST-crossing zones, plus Bangladesh phones.
import { describe, expect, it, vi } from 'vitest';
import { BANGLADESH_PHONES, FIXTURE_PHONE_NUMBERS, SEED_NOW, seed } from './seed.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HOUR = 3_600_000;

/** Wall-clock "YYYY-MM-DDTHH:mm" of an instant in an IANA zone, via the runtime's ICU tz database. */
function wallClock(iso: string, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
const offset = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(iso))
    .find((p) => p.type === 'timeZoneName')!.value;
const wallHours = (a: string, b: string) => (Date.parse(`${b}Z`) - Date.parse(`${a}Z`)) / HOUR;

describe('seed users and events', () => {
  it('uses stable, unique UUIDs and valid references', () => {
    const ids = [...seed.users, ...seed.events].map((r) => r.id);
    for (const id of ids) expect(id).toMatch(UUID);
    expect(new Set(ids).size).toBe(ids.length);
    const userIds = new Set(seed.users.map((u) => u.id));
    for (const e of seed.events) expect(userIds.has(e.hostId), e.title).toBe(true);
  });

  it('is identical on every load and cannot be mutated by a test', async () => {
    vi.resetModules();
    const again = await import('./seed.ts');
    expect(again.seed).not.toBe(seed);
    expect(again.seed).toEqual(seed);
    expect(seed.events.find((e) => e.timeZone === 'America/New_York')?.startsAt).toBe('2026-11-01T02:00:00.000Z');
    expect(() => {
      (seed.users as unknown as unknown[]).push({});
    }).toThrow(TypeError);
    expect(() => {
      (seed.events[0] as { title: string }).title = 'changed';
    }).toThrow(TypeError);
  });

  it('pins a reference "now" that is before every seeded event', () => {
    for (const e of seed.events) expect(Date.parse(e.startsAt)).toBeGreaterThan(Date.parse(SEED_NOW));
  });

  it('includes a Dhaka host and a Dhaka event (UTC+06:00, no DST)', () => {
    expect(seed.users.some((u) => u.timeZone === 'Asia/Dhaka' && u.phone?.startsWith('+880'))).toBe(true);
    const dhaka = seed.events.filter((e) => e.timeZone === 'Asia/Dhaka');
    expect(dhaka.length).toBeGreaterThan(0);
    for (const e of dhaka) {
      expect(offset(e.startsAt, e.timeZone)).toBe('GMT+06:00');
      expect(offset(e.endsAt, e.timeZone)).toBe('GMT+06:00');
    }
  });

  it('stores wall-clock values that agree with the UTC instants in the event zone', () => {
    for (const e of seed.events) {
      expect(wallClock(e.startsAt, e.timeZone), e.title).toBe(e.localStart);
      expect(wallClock(e.endsAt, e.timeZone), e.title).toBe(e.localEnd);
      expect(Date.parse(e.endsAt)).toBeGreaterThan(Date.parse(e.startsAt));
    }
  });

  it('has events crossing both the fall-back and spring-forward transitions', () => {
    const crossing = seed.events.filter((e) => offset(e.startsAt, e.timeZone) !== offset(e.endsAt, e.timeZone));
    const elapsed = (e: (typeof crossing)[number]) => (Date.parse(e.endsAt) - Date.parse(e.startsAt)) / HOUR;
    // Fall back: 22:00 EDT to 03:00 EST is 5 wall-clock hours but 6 real hours.
    const fallBack = crossing.find((e) => elapsed(e) > wallHours(e.localStart, e.localEnd));
    expect(fallBack && [elapsed(fallBack), wallHours(fallBack.localStart, fallBack.localEnd)]).toEqual([6, 5]);
    // Spring forward: 23:00 EST to 04:00 EDT is 5 wall-clock hours but 4 real hours.
    const springForward = crossing.find((e) => elapsed(e) < wallHours(e.localStart, e.localEnd));
    expect(springForward && [elapsed(springForward), wallHours(springForward.localStart, springForward.localEnd)]).toEqual([
      4, 5,
    ]);
  });

  it('has an event starting in the repeated fall-back hour, at its first occurrence', () => {
    // 01:30 happens twice in New York on 2026-11-01 (EDT, then EST); the seed pins the earlier instant.
    const repeated = seed.events.find(
      (e) => wallClock(new Date(Date.parse(e.startsAt) + HOUR).toISOString(), e.timeZone) === e.localStart,
    );
    expect(repeated?.localStart).toBe('2026-11-01T01:30');
    expect(repeated && offset(repeated.startsAt, repeated.timeZone)).toBe('GMT-04:00');
  });

  it('uses zones the runtime recognises for every user and event', () => {
    for (const z of [...seed.users, ...seed.events].map((r) => r.timeZone))
      expect(new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone).toBe(z);
  });

  it('uses only reserved email domains and listed fixture phone numbers', () => {
    for (const u of seed.users) {
      expect(u.email).toMatch(/@(example\.(com|org|net)|[a-z0-9-]+\.test)$/);
      if (u.phone) expect(FIXTURE_PHONE_NUMBERS.has(u.phone), u.phone).toBe(true);
    }
  });

  it('keeps Unicode display names intact (no ASCII folding)', () => {
    expect(seed.users.some((u) => /[ঀ-৿]/.test(u.displayName))).toBe(true);
  });
});

describe('Bangladesh phone fixtures', () => {
  const BENGALI_DIGITS = '০১২৩৪৫৬৭৮৯';
  const asciiDigits = (s: string) =>
    [...s]
      .map((c) => (BENGALI_DIGITS.includes(c) ? String(BENGALI_DIGITS.indexOf(c)) : c))
      .join('')
      .replace(/\D/g, '');

  it('covers local, international, unprefixed and Bengali-digit input forms', () => {
    const inputs = BANGLADESH_PHONES.map((p) => p.input);
    expect(inputs.some((i) => i.startsWith('01'))).toBe(true);
    expect(inputs.some((i) => i.startsWith('+880'))).toBe(true);
    expect(inputs.some((i) => i.startsWith('880'))).toBe(true);
    expect(inputs.some((i) => [...i].some((c) => BENGALI_DIGITS.includes(c)))).toBe(true);
  });

  it('pairs each valid input with an E.164 mobile number whose digits it contains', () => {
    for (const p of BANGLADESH_PHONES.filter((x) => x.e164)) {
      expect(p.e164).toMatch(/^\+8801[3-9]\d{8}$/);
      expect(asciiDigits(p.input).endsWith(p.e164!.slice(4)), p.input).toBe(true);
      expect(FIXTURE_PHONE_NUMBERS.has(p.e164!)).toBe(true);
    }
  });

  it('includes invalid inputs that a normaliser must reject', () => {
    const invalid = BANGLADESH_PHONES.filter((p) => p.e164 === null);
    expect(invalid.length).toBeGreaterThanOrEqual(2);
    for (const p of invalid) expect(p.reason, p.input).toBeTruthy();
  });
});
