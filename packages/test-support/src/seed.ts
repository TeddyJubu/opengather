// Deterministic seed data (FND-010). Literal values, no randomness: every load yields the same IDs, instants and order.
// No users or events tables exist yet: they arrive with auth (P1-T01) and events (P1-T04), which should insert these
// records so tests in every phase share one known world.
//
// Phone numbers are syntactically valid and may belong to real subscribers. Never send to them. No messaging adapter
// exists yet; the task that adds one must also add a domain-level guard that refuses these numbers outside production
// (adapters cannot import this test-only package). FIXTURE_PHONE_NUMBERS below is the list to copy into that guard.

export interface SeedUser {
  id: string;
  displayName: string;
  email: string;
  /** E.164, or null for a user without a phone. */
  phone: string | null;
  locale: string;
  timeZone: string;
}

export interface SeedEvent {
  id: string;
  hostId: string;
  title: string;
  /** IANA zone the host scheduled in. */
  timeZone: string;
  /** UTC instants (what PostgreSQL stores as timestamptz). */
  startsAt: string;
  endsAt: string;
  /** Wall-clock values in `timeZone`, "YYYY-MM-DDTHH:mm" (what the host typed). */
  localStart: string;
  localEnd: string;
}

export interface PhoneFixture {
  input: string;
  /** Expected E.164 result, or null when a normaliser must reject the input. */
  e164: string | null;
  reason?: string;
}

/** A reference "now" before every seeded event; start a ManualClock here. */
export const SEED_NOW = '2026-10-15T09:00:00.000Z';

const USER = {
  nusrat: '00000000-0000-4000-8000-000000000101',
  rafiq: '00000000-0000-4000-8000-000000000102',
  maya: '00000000-0000-4000-8000-000000000103',
  lea: '00000000-0000-4000-8000-000000000104',
};

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

export const seed: { readonly users: readonly SeedUser[]; readonly events: readonly SeedEvent[] } = deepFreeze({
  users: [
    {
      id: USER.nusrat,
      displayName: 'নুসরাত জাহান',
      email: 'nusrat@example.com',
      phone: '+8801712345678',
      locale: 'bn-BD',
      timeZone: 'Asia/Dhaka',
    },
    {
      id: USER.rafiq,
      displayName: 'Rafiq Hasan',
      email: 'rafiq@example.org',
      phone: '+8801812345678',
      locale: 'en-BD',
      timeZone: 'Asia/Dhaka',
    },
    {
      id: USER.maya,
      displayName: 'Maya Ortiz',
      email: 'maya@example.com',
      // NANP 555-01XX is reserved for fiction.
      phone: '+12025550143',
      locale: 'en-US',
      timeZone: 'America/New_York',
    },
    {
      id: USER.lea,
      displayName: 'Léa Dubois',
      email: 'lea@opengather.test',
      phone: null,
      locale: 'fr-FR',
      timeZone: 'Europe/Paris',
    },
  ],
  events: [
    {
      // Asia/Dhaka is UTC+06:00 all year.
      id: '00000000-0000-4000-8000-000000000201',
      hostId: USER.nusrat,
      title: 'বিজয় দিবসের নৈশভোজ',
      timeZone: 'Asia/Dhaka',
      startsAt: '2026-12-16T13:00:00.000Z',
      endsAt: '2026-12-16T16:00:00.000Z',
      localStart: '2026-12-16T19:00',
      localEnd: '2026-12-16T22:00',
    },
    {
      // Crosses the fall-back transition (2026-11-01 02:00 EDT -> 01:00 EST): 5 wall-clock hours, 6 real hours.
      id: '00000000-0000-4000-8000-000000000202',
      hostId: USER.maya,
      title: 'Late-night jazz across the clock change',
      timeZone: 'America/New_York',
      startsAt: '2026-11-01T02:00:00.000Z',
      endsAt: '2026-11-01T08:00:00.000Z',
      localStart: '2026-10-31T22:00',
      localEnd: '2026-11-01T03:00',
    },
    {
      // Crosses the spring-forward gap (2027-03-14 02:00 EST -> 03:00 EDT): 5 wall-clock hours, 4 real hours.
      id: '00000000-0000-4000-8000-000000000203',
      hostId: USER.maya,
      title: 'Overnight hike into daylight saving time',
      timeZone: 'America/New_York',
      startsAt: '2027-03-14T04:00:00.000Z',
      endsAt: '2027-03-14T08:00:00.000Z',
      localStart: '2027-03-13T23:00',
      localEnd: '2027-03-14T04:00',
    },
    {
      // Starts in the repeated hour: 01:30 happens twice on 2026-11-01 in New York. This is the first (EDT) occurrence.
      id: '00000000-0000-4000-8000-000000000204',
      hostId: USER.maya,
      title: 'Coffee in the hour that happens twice',
      timeZone: 'America/New_York',
      startsAt: '2026-11-01T05:30:00.000Z',
      endsAt: '2026-11-01T05:55:00.000Z',
      localStart: '2026-11-01T01:30',
      localEnd: '2026-11-01T01:55',
    },
  ],
});

/** User-entered Bangladesh numbers in the forms people actually type, with the expected normalisation. */
export const BANGLADESH_PHONES: readonly PhoneFixture[] = deepFreeze([
  { input: '01712-345678', e164: '+8801712345678' },
  { input: '+880 1712 345678', e164: '+8801712345678' },
  { input: '8801812345678', e164: '+8801812345678' },
  { input: '০১৯১১-২২৩৩৪৪', e164: '+8801911223344' },
  { input: '01512345678', e164: '+8801512345678' },
  { input: '01212345678', e164: null, reason: 'No mobile operator uses the 012 prefix.' },
  { input: '0171234567', e164: null, reason: 'One digit short of the 11-digit national number.' },
  { input: '+880 2 9123456', e164: null, reason: 'A Dhaka landline; text messages cannot reach it.' },
]);

/** Every phone number appearing in the fixtures. Messaging adapters must never send to these. */
export const FIXTURE_PHONE_NUMBERS: ReadonlySet<string> = new Set([
  ...seed.users.flatMap((u) => (u.phone ? [u.phone] : [])),
  ...BANGLADESH_PHONES.flatMap((p) => (p.e164 ? [p.e164] : [])),
]);
