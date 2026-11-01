// AT-FND-010: tests move time explicitly instead of sleeping.
import { describe, expect, it } from 'vitest';
import { ManualClock } from './clock.ts';

describe('ManualClock', () => {
  it('starts at the given instant and only moves when told to', () => {
    const clock = new ManualClock('2026-11-01T05:30:00Z');
    expect(clock.now().toISOString()).toBe('2026-11-01T05:30:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-11-01T05:30:00.000Z');
  });

  it('advances by milliseconds and jumps to an instant', () => {
    const clock = new ManualClock(new Date('2026-11-01T05:30:00Z'));
    clock.advance(30_000);
    expect(clock.now().toISOString()).toBe('2026-11-01T05:30:30.000Z');
    clock.set('2027-03-14T07:00:00Z');
    expect(clock.now().toISOString()).toBe('2027-03-14T07:00:00.000Z');
    clock.set('2027-03-14T13:00:00+06:00');
    expect(clock.now().toISOString()).toBe('2027-03-14T07:00:00.000Z');
  });

  it('can be passed as a bare now() dependency', () => {
    const clock = new ManualClock('2026-11-01T00:00:00Z');
    const deps = { now: clock.now };
    clock.advance(1);
    expect(deps.now().toISOString()).toBe('2026-11-01T00:00:00.001Z');
  });

  it('returns a copy, so a caller mutating the Date cannot move the clock', () => {
    const clock = new ManualClock('2026-11-01T00:00:00Z');
    clock.now().setUTCFullYear(1999);
    expect(clock.now().toISOString()).toBe('2026-11-01T00:00:00.000Z');
  });

  it('rejects invalid instants and backwards or non-finite advances', () => {
    expect(() => new ManualClock('not a date')).toThrow(RangeError);
    const clock = new ManualClock('2026-11-01T00:00:00Z');
    expect(() => clock.set('2026-13-01T00:00:00Z')).toThrow(RangeError);
    expect(() => clock.advance(-1)).toThrow(RangeError);
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError);
    // Beyond the largest Date (8.64e15 ms) now() would return Invalid Date.
    expect(() => clock.advance(8.64e15)).toThrow(RangeError);
    // Without a zone the instant would depend on the machine's time zone.
    expect(() => clock.set('2026-11-01T00:00')).toThrow(RangeError);
    expect(() => new ManualClock('2026-11-01')).toThrow(RangeError);
    // Date would silently roll these over to another day.
    expect(() => clock.set('2026-02-30T00:00:00Z')).toThrow(RangeError);
    expect(() => clock.set('2026-11-01T24:00:00Z')).toThrow(RangeError);
    expect(() => clock.set('2026-11-01T10:00:00+25:00')).toThrow(RangeError);
    expect(clock.now().toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(() => clock.set('2028-02-29T00:00:00Z')).not.toThrow();
  });
});
