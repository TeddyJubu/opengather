// AT-EVT-001..003, AT-EVT-007, AT-INV-003 unit layer: the pure hosting rules (form validation, publish checks,
// reopening an event for editing, and parsing invitation recipients).
import { describe, expect, it } from 'vitest';
import type { EventRow } from '@cool-events/db';
import { EVENT_LIMITS, eventToInput, parseRecipients, publishProblems, validateEvent, type EventInput } from './hosting.ts';

const input = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Rooftop iftar',
  description: '',
  tbd: false,
  startDate: '2027-03-05',
  startTime: '18:15',
  startChoice: '',
  endDate: '',
  endTime: '',
  endChoice: '',
  timeZone: 'Asia/Dhaka',
  locationArea: '',
  venue: '',
  capacity: '',
  visibility: 'unlisted',
  ...over,
});

const errors = (over: Partial<EventInput>) => {
  const r = validateEvent(input(over));
  return r.ok ? {} : r.errors;
};

describe('validateEvent (AT-EVT-001..003)', () => {
  it('accepts a minimal draft: a title and a time in an IANA zone', () => {
    const r = validateEvent(input());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fields.startsAt?.toISOString()).toBe('2027-03-05T12:15:00.000Z');
  });

  it('allows 120 characters of title, counted as characters (Bangla, emoji), and refuses 121 or a blank title', () => {
    expect(EVENT_LIMITS.title).toBe(120);
    expect(errors({ title: 'ই'.repeat(120) })).toEqual({});
    expect(errors({ title: '🎉'.repeat(120) })).toEqual({});
    expect(errors({ title: 'x'.repeat(121) }).title).toBeDefined();
    expect(errors({ title: '   ' }).title).toBe('Enter a title.');
  });

  it('keeps a description as text up to its limit, whatever it contains', () => {
    const r = validateEvent(input({ description: '<script>alert(1)</script>\r\n- one' }));
    expect(r.ok && r.fields.description).toBe('<script>alert(1)</script>\n- one');
    expect(errors({ description: 'x'.repeat(EVENT_LIMITS.description + 1) }).description).toBeDefined();
  });

  it('needs a real zone, a real date and both parts of a time, unless the date is to be announced', () => {
    expect(errors({ timeZone: 'Mars/Olympus' }).timeZone).toBeDefined();
    expect(errors({ startDate: '2027-02-30' }).start).toBe('Enter a real date and a time.');
    expect(errors({ startTime: '' }).start).toContain('Date to be announced');
    const tbd = validateEvent(input({ tbd: true, startDate: '', startTime: '' }));
    expect(tbd.ok && tbd.fields.startsAt).toBeNull();
  });

  it('refuses a skipped wall time and asks which one for a repeated wall time, then uses the choice', () => {
    expect(errors({ timeZone: 'America/New_York', startDate: '2027-03-14', startTime: '02:30' }).start).toContain(
      'does not exist',
    );
    const twice = { timeZone: 'America/New_York', startDate: '2027-11-07', startTime: '01:30' };
    const ask = validateEvent(input(twice));
    expect(ask.ok).toBe(false);
    if (!ask.ok) expect(ask.ambiguous).toEqual([{ field: 'start', earlier: expect.any(Date), later: expect.any(Date) }]);
    const earlier = validateEvent(input({ ...twice, startChoice: 'earlier' }));
    const later = validateEvent(input({ ...twice, startChoice: 'later' }));
    expect(earlier.ok && earlier.fields.startsAt?.toISOString()).toBe('2027-11-07T05:30:00.000Z');
    expect(later.ok && later.fields.startsAt?.toISOString()).toBe('2027-11-07T06:30:00.000Z');
  });

  it('takes an optional end that must have both parts and come after the start', () => {
    expect(errors({ endDate: '2027-03-05', endTime: '20:00' })).toEqual({});
    expect(errors({ endDate: '2027-03-05', endTime: '' }).end).toContain('both');
    expect(errors({ endDate: '2027-03-05', endTime: '18:15' }).end).toBe('The end must be after the start.');
  });

  it('refuses a capacity that is not a whole number in range, and an unknown visibility', () => {
    for (const capacity of ['0', '-1', '1.5', 'ten', String(EVENT_LIMITS.capacity + 1)])
      expect(errors({ capacity }).capacity).toBeDefined();
    expect(errors({ capacity: '1' })).toEqual({});
    expect(errors({ visibility: 'secret' }).visibility).toBeDefined();
  });
});

describe('eventToInput (AT-EVT-003)', () => {
  const row = (startsAt: Date | null, timeZone = 'America/New_York') =>
    ({
      title: 't',
      description: '',
      startsAt,
      endsAt: null,
      timeZone,
      locationArea: null,
      visibility: 'unlisted',
    }) as unknown as EventRow;

  it('reopens a repeated-hour event with the choice its stored instant implies, so it validates again', () => {
    for (const [iso, choice] of [
      ['2027-11-07T05:30:00.000Z', 'earlier'],
      ['2027-11-07T06:30:00.000Z', 'later'],
    ] as const) {
      const back = eventToInput(row(new Date(iso)), null, null);
      expect(back).toMatchObject({ startDate: '2027-11-07', startTime: '01:30', startChoice: choice });
      const again = validateEvent(back);
      expect(again.ok && again.fields.startsAt?.toISOString()).toBe(iso);
    }
  });

  it('reopens an ordinary time, and a date to be announced, with no choice', () => {
    expect(eventToInput(row(new Date('2027-03-05T12:15:00Z'), 'Asia/Dhaka'), null, null)).toMatchObject({
      startDate: '2027-03-05',
      startTime: '18:15',
      startChoice: '',
    });
    expect(eventToInput(row(null), null, null)).toMatchObject({ tbd: true, startDate: '', startChoice: '' });
  });
});

describe('publishProblems (AT-EVT-007)', () => {
  const now = new Date('2027-01-01T00:00:00Z');
  it('needs a title and a time that has not passed; a date to be announced may publish', () => {
    expect(publishProblems({ title: 'x', startsAt: new Date('2027-02-01T00:00:00Z'), endsAt: null }, now)).toEqual([]);
    expect(publishProblems({ title: 'x', startsAt: null, endsAt: null }, now)).toEqual([]);
    expect(publishProblems({ title: ' ', startsAt: null, endsAt: null }, now)).toEqual(['Add a title.']);
    expect(publishProblems({ title: 'x', startsAt: new Date('2026-12-01T00:00:00Z'), endsAt: null }, now)).toHaveLength(1);
  });
});

describe('parseRecipients (AT-INV-003)', () => {
  it('splits on commas, semicolons and whitespace, unwraps <>, lowercases and deduplicates', () => {
    expect(parseRecipients('A@x.org, a@X.org; <b@y.org>\nnot-an-address', new Set(), 'host@z.org')).toEqual({
      valid: ['a@x.org', 'b@y.org'],
      invalid: ['not-an-address'],
      skipped: [],
    });
  });

  it('skips the host and anyone already invited, and refuses an address over 254 characters', () => {
    const long = `${'a'.repeat(250)}@x.org`;
    expect(parseRecipients(`host@z.org, in@x.org, ${long}`, new Set(['in@x.org']), 'HOST@z.org')).toEqual({
      valid: [],
      invalid: [long],
      skipped: ['host@z.org', 'in@x.org'],
    });
  });
});
