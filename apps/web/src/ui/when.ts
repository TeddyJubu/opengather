// Shown in the event's own zone and labelled with it, so a reader elsewhere is not misled.
const zone = (z: string) => `${z.replaceAll('_', ' ')} time`;

export function formatWhen(
  startsAt: Date | null,
  timeZone: string,
  endsAt: Date | null = null,
  style: 'full' | 'medium' = 'full',
) {
  if (!startsAt) return 'Date to be announced';
  const f = (d: Date) => new Intl.DateTimeFormat('en', { dateStyle: style, timeStyle: 'short', timeZone }).format(d);
  if (!endsAt) return `${f(startsAt)} (${zone(timeZone)})`;
  const sameDay =
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(startsAt) ===
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(endsAt);
  const end = sameDay ? new Intl.DateTimeFormat('en', { timeStyle: 'short', timeZone }).format(endsAt) : f(endsAt);
  return `${f(startsAt)} to ${end} (${zone(timeZone)})`;
}
