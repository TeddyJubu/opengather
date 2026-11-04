'use server';

import { ForbiddenError, INTENTS, respond, rsvpLabel, type Intent } from '@/server/invitations';

export type RsvpState =
  { status: 'saved'; label: ReturnType<typeof rsvpLabel> } | { status: 'full' | 'closed' | 'denied' | 'error' };

export async function saveRsvp(slug: string, intent: Intent): Promise<RsvpState> {
  if (typeof slug !== 'string' || !INTENTS.includes(intent)) return { status: 'error' };
  try {
    const r = await respond(slug, intent);
    if (r.status !== 'saved') return { status: r.status };
    return { status: 'saved', label: rsvpLabel(r.participation) };
  } catch (err) {
    if (err instanceof ForbiddenError) return { status: 'denied' };
    // Only the error class and code: a driver error can quote private values in its message.
    console.error(
      '[rsvp] response could not be saved',
      err instanceof Error ? err.name : 'unknown',
      (err as { code?: unknown }).code ?? '',
    );
    return { status: 'error' };
  }
}
