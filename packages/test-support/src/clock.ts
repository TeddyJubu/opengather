// Strings must be ISO 8601 with a time and a zone (Z or an offset), so an instant never depends on the machine's time
// zone, and every field must be in range, because Date silently rolls 2026-02-30 over to March 2.
const ZONED = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2}))$/;

function validString(at: string): boolean {
  const m = ZONED.exec(at);
  if (!m) return false;
  const [y, mo, d, h, mi, s = 0, oh = 0, om = 0] = m.slice(1).map((v) => (v === undefined ? undefined : Number(v)));
  const daysInMonth = new Date(Date.UTC(y!, mo!, 0)).getUTCDate();
  return mo! >= 1 && mo! <= 12 && d! >= 1 && d! <= daysInMonth && h! < 24 && mi! < 60 && s < 60 && oh <= 14 && om < 60;
}

function toMs(at: Date | string): number {
  if (typeof at === 'string' && !validString(at)) throw new RangeError(`Not a zoned ISO 8601 instant: ${at}`);
  const ms = new Date(at).getTime();
  if (!Number.isFinite(ms)) throw new RangeError(`Invalid instant: ${String(at)}`);
  return ms;
}

/**
 * A clock that moves only when a test says so. Pass `clock.now` wherever a service takes `now: () => Date`
 * (for example `SystemDeps.now`), then `advance()` across a threshold instead of sleeping.
 */
export class ManualClock {
  #ms: number;

  constructor(start: Date | string) {
    this.#ms = toMs(start);
  }

  /** A fresh Date each call, so callers cannot move the clock by mutating it. */
  readonly now = (): Date => new Date(this.#ms);

  advance(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError(`advance() needs a finite, non-negative duration: ${ms}`);
    this.#ms = toMs(new Date(this.#ms + ms));
  }

  /** Jump to an instant, forwards or backwards (for clock-skew cases). */
  set(at: Date | string): void {
    this.#ms = toMs(at);
  }
}
