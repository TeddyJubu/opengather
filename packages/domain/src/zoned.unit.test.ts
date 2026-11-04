import { describe, expect, it } from 'vitest';
import { resolveLocal, toLocal } from './zoned.ts';

describe('resolveLocal (AT-EVT-003)', () => {
  it('resolves an ordinary Dhaka evening (no daylight saving, UTC+6)', () => {
    expect(resolveLocal({ date: '2026-12-16', time: '19:30' }, 'Asia/Dhaka')).toEqual({
      kind: 'exact',
      at: new Date('2026-12-16T13:30:00.000Z'),
    });
  });

  it('refuses the skipped hour when New York springs forward', () => {
    expect(resolveLocal({ date: '2027-03-14', time: '02:30' }, 'America/New_York')).toEqual({ kind: 'nonexistent' });
  });

  it('offers both instants of the repeated hour when New York falls back', () => {
    expect(resolveLocal({ date: '2026-11-01', time: '01:30' }, 'America/New_York')).toEqual({
      kind: 'ambiguous',
      earlier: new Date('2026-11-01T05:30:00.000Z'),
      later: new Date('2026-11-01T06:30:00.000Z'),
    });
  });

  it('handles a half-hour zone and a southern-hemisphere transition', () => {
    expect(resolveLocal({ date: '2026-07-01', time: '09:00' }, 'Asia/Kolkata')).toEqual({
      kind: 'exact',
      at: new Date('2026-07-01T03:30:00.000Z'),
    });
    expect(resolveLocal({ date: '2026-10-04', time: '02:15' }, 'Australia/Sydney')).toEqual({ kind: 'nonexistent' });
  });

  it('rejects impossible dates and malformed input', () => {
    expect(resolveLocal({ date: '2027-02-30', time: '10:00' }, 'UTC').kind).toBe('invalid');
    expect(resolveLocal({ date: '2027-02-10', time: '24:00' }, 'UTC').kind).toBe('invalid');
    expect(resolveLocal({ date: '10/02/2027', time: '10:00' }, 'UTC').kind).toBe('invalid');
  });

  it('round-trips through toLocal', () => {
    const at = new Date('2027-01-10T13:00:00.000Z');
    expect(toLocal(at, 'Asia/Dhaka')).toEqual({ date: '2027-01-10', time: '19:00' });
    expect(resolveLocal(toLocal(at, 'Asia/Dhaka'), 'Asia/Dhaka')).toEqual({ kind: 'exact', at });
  });
});
