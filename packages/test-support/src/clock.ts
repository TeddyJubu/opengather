function toMs(at: Date | string): number {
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
    this.#ms += ms;
  }

  /** Jump to an instant, forwards or backwards (for clock-skew cases). */
  set(at: Date | string): void {
    this.#ms = toMs(at);
  }
}
