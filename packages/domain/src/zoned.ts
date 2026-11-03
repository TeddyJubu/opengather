// EVT-003: a host types a wall-clock date and time in an IANA zone. Some wall times do not exist (the hour skipped when
// clocks go forward) and some happen twice (the hour repeated when they go back); both need an explicit choice.
// ponytail: Intl only, because Node 26 has no Temporal yet. Swap for Temporal.ZonedDateTime once it ships unflagged.

export type LocalDateTime = { date: string; time: string };
export type Resolution =
  { kind: 'exact'; at: Date } | { kind: 'ambiguous'; earlier: Date; later: Date } | { kind: 'nonexistent' } | { kind: 'invalid' };

const parts = (at: Date, timeZone: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(at)
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};

/** The wall-clock date and time of an instant in a zone. */
export function toLocal(at: Date, timeZone: string): LocalDateTime {
  return parts(at, timeZone);
}

/** Every instant whose wall clock in `timeZone` reads exactly `local`: zero, one or two of them. */
export function resolveLocal(local: LocalDateTime, timeZone: string): Resolution {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(local.date);
  const t = /^(\d{2}):(\d{2})$/.exec(local.time);
  if (!m || !t) return { kind: 'invalid' };
  const asUtc = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +t[1]!, +t[2]!);
  // Date.UTC rolls 31 February into March; a wall time that does not round-trip as UTC is not a real date.
  if (Number.isNaN(asUtc) || parts(new Date(asUtc), 'UTC').date !== local.date || +t[1]! > 23 || +t[2]! > 59)
    return { kind: 'invalid' };
  // A zone's offset a day either side of the wall time covers both sides of any transition (none are a day apart).
  const offset = (at: number) => {
    const w = parts(new Date(at), timeZone);
    const [y, mo, d] = w.date.split('-').map(Number);
    const [h, mi] = w.time.split(':').map(Number);
    return Date.UTC(y!, mo! - 1, d!, h!, mi!) - Math.floor(at / 60_000) * 60_000;
  };
  const candidates = [...new Set([offset(asUtc - 86_400_000), offset(asUtc + 86_400_000)])]
    .map((o) => asUtc - o)
    .filter((at) => {
      const w = parts(new Date(at), timeZone);
      return w.date === local.date && w.time === local.time;
    })
    .sort((a, b) => a - b);
  if (candidates.length === 0) return { kind: 'nonexistent' };
  if (candidates.length === 1) return { kind: 'exact', at: new Date(candidates[0]!) };
  return { kind: 'ambiguous', earlier: new Date(candidates[0]!), later: new Date(candidates[1]!) };
}
